<?php

namespace App\Support\ChirpStack;

use App\Models\AppSetting;
use Illuminate\Support\Facades\Http;

/**
 * ChirpStack v4 gRPC-web client for Mowana. It reads lists, and creates gateways and devices; it never edits or
 * deletes anything that already exists in ChirpStack (the only delete removes a device this request just created,
 * when its keys could not be saved). Connection details come from Settings > ChirpStack.
 */
class Client
{
    public const MAC = ['1.0.0', '1.0.1', '1.0.2', '1.0.3', '1.0.4', '1.1.0'];

    public const REGION = [0 => 'EU868', 2 => 'US915', 3 => 'CN779', 4 => 'EU433', 5 => 'AU915', 6 => 'CN470', 7 => 'AS923', 8 => 'KR920',
        9 => 'IN865', 10 => 'RU864', 11 => 'ISM2400', 12 => 'AS923-2', 13 => 'AS923-3', 14 => 'AS923-4'];

    public static function settings(): array
    {
        return AppSetting::get('chirpstack') + ['url' => 'https://teemane.leeroysystems.co.bw', 'token' => null, 'tenant_id' => null, 'application_id' => null];
    }

    public static function configured(): bool
    {
        $s = self::settings();

        return ! empty($s['url']) && ! empty($s['token']) && ! empty($s['tenant_id']);
    }

    public static function public(): array
    {
        $s = self::settings();

        return ['configured' => self::configured(), 'url' => $s['url'], 'hasToken' => ! empty($s['token']), 'tenantId' => $s['tenant_id'] ?? '', 'applicationId' => $s['application_id'] ?? ''];
    }

    public function __construct(private ?array $cfg = null)
    {
        $this->cfg ??= self::settings();
    }

    /** One unary gRPC-web call. Returns the decoded response message. */
    public function call(string $method, string $body): array
    {
        if (empty($this->cfg['url']) || empty($this->cfg['token'])) {
            throw new ChirpStackException('ChirpStack is not connected yet. An administrator sets it up in Settings › ChirpStack.', 0);
        }
        $frame = "\x00".pack('N', strlen($body)).$body;
        try {
            $r = Http::timeout(20)->withToken($this->cfg['token'])
                ->withHeaders(['x-grpc-web' => '1', 'Accept' => 'application/grpc-web+proto', 'User-Agent' => 'Mowana-MDMS/1.0'])
                ->withBody($frame, 'application/grpc-web+proto')
                ->post(rtrim($this->cfg['url'], '/').'/'.$method);
        } catch (\Throwable $e) {
            throw new ChirpStackException('Could not reach ChirpStack: '.$e->getMessage(), 14);
        }
        $buf = $r->body();
        $msg = '';
        $trailers = '';
        for ($i = 0; $i + 5 <= strlen($buf);) {
            $flag = ord($buf[$i]);
            $n = unpack('N', substr($buf, $i + 1, 4))[1];
            $part = substr($buf, $i + 5, $n);
            $flag & 0x80 ? $trailers .= $part : $msg = $part;
            $i += 5 + $n;
        }
        $status = $r->header('grpc-status') !== '' ? $r->header('grpc-status') : (preg_match('/grpc-status:\s*(\d+)/i', $trailers, $m) ? $m[1] : ($r->successful() ? '0' : null));
        if (! $r->successful() || (string) $status !== '0') {
            $text = $r->header('grpc-message') ?: (preg_match('/grpc-message:\s*([^\r\n]*)/i', $trailers, $m) ? $m[1] : 'HTTP '.$r->status());
            throw new ChirpStackException('ChirpStack: '.rawurldecode($text), (int) ($status ?? 2));
        }

        return Proto::decode($msg);
    }

    private function tenant(): string
    {
        if (empty($this->cfg['tenant_id'])) {
            throw new ChirpStackException('Set the ChirpStack tenant ID in Settings › ChirpStack.', 0);
        }

        return $this->cfg['tenant_id'];
    }

    public function deviceProfiles(): array
    {
        $r = $this->call('api.DeviceProfileService/List', Proto::uint(1, 500).Proto::str(4, $this->tenant()));

        return array_map(fn ($p) => [
            'id' => Proto::getStr($p, 1), 'name' => Proto::getStr($p, 4), 'region' => self::REGION[Proto::getInt($p, 5)] ?? '?',
            'mac' => self::MAC[Proto::getInt($p, 6)] ?? '?', 'otaa' => Proto::getInt($p, 8) === 1,
            'classB' => Proto::getInt($p, 9) === 1, 'classC' => Proto::getInt($p, 10) === 1,
        ], Proto::getAll($r, 2));
    }

    public function applications(): array
    {
        $r = $this->call('api.ApplicationService/List', Proto::uint(1, 500).Proto::str(4, $this->tenant()));

        return array_map(fn ($a) => ['id' => Proto::getStr($a, 1), 'name' => Proto::getStr($a, 4)], Proto::getAll($r, 2));
    }

    public function gateways(): array
    {
        $r = $this->call('api.GatewayService/List', Proto::uint(1, 1000).Proto::str(4, $this->tenant()));

        return array_map(fn ($g) => ['id' => Proto::getStr($g, 2), 'name' => Proto::getStr($g, 3)], Proto::getAll($r, 2));
    }

    /** null when ChirpStack has no such device. */
    public function device(string $devEui): ?array
    {
        try {
            $r = $this->call('api.DeviceService/Get', Proto::str(1, strtolower($devEui)));
        } catch (ChirpStackException $e) {
            if ($e->getCode() === 5) { // NOT_FOUND
                return null;
            }
            throw $e;
        }
        $d = Proto::getAll($r, 1)[0] ?? [];

        return ['devEui' => Proto::getStr($d, 1), 'name' => Proto::getStr($d, 2), 'applicationId' => Proto::getStr($d, 4), 'deviceProfileId' => Proto::getStr($d, 5)];
    }

    public function gatewayExists(string $id): bool
    {
        try {
            $this->call('api.GatewayService/Get', Proto::str(1, strtolower($id)));

            return true;
        } catch (ChirpStackException $e) {
            if ($e->getCode() === 5) {
                return false;
            }
            throw $e;
        }
    }

    public function createGateway(array $g): void
    {
        $loc = Proto::double(1, $g['latitude']).Proto::double(2, $g['longitude']).Proto::double(3, $g['altitude'] ?? null).Proto::uint(4, 2); // source CONFIG
        $gw = Proto::str(1, strtolower($g['gateway_id'])).Proto::str(2, $g['name']).Proto::str(3, $g['description'] ?? '')
            .Proto::bytes(4, $loc).Proto::str(5, $this->tenant()).Proto::map(6, $g['tags'] ?? []).Proto::uint(8, (int) ($g['stats_interval'] ?? 30));
        $this->call('api.GatewayService/Create', Proto::bytes(1, $gw));
    }

    /** Creates the device and its OTAA key. If the key cannot be stored, the new device is removed again. */
    public function createDevice(array $d): void
    {
        $eui = strtolower($d['dev_eui']);
        $dev = Proto::str(1, $eui).Proto::str(2, $d['name']).Proto::str(3, $d['description'] ?? '').Proto::str(4, $d['application_id'])
            .Proto::str(5, $d['device_profile_id']).Proto::map(9, $d['tags'] ?? []).Proto::str(10, strtolower($d['join_eui'] ?? ''));
        $this->call('api.DeviceService/Create', Proto::bytes(1, $dev));
        try {
            // LoRaWAN 1.0.x: ChirpStack keeps the AppKey in nwk_key; 1.1 uses both
            $keys = Proto::str(1, $eui).Proto::str(2, strtolower($d['app_key'])).Proto::str(3, strtolower($d['app_key']));
            $this->call('api.DeviceService/CreateKeys', Proto::bytes(1, $keys));
        } catch (ChirpStackException $e) {
            try {
                $this->call('api.DeviceService/Delete', Proto::str(1, $eui));
            } catch (\Throwable) {
                // reported below
            }
            throw new ChirpStackException('The device was not added: ChirpStack refused its AppKey ('.$e->getMessage().').', $e->getCode());
        }
    }

    /** Settings > ChirpStack "Test connection": finds the tenant when the key can list tenants. */
    public function findTenant(): ?string
    {
        $r = $this->call('api.TenantService/List', Proto::uint(1, 10));
        $all = Proto::getAll($r, 2);

        return count($all) === 1 ? Proto::getStr($all[0], 1) : null;
    }
}
