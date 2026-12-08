<?php

namespace Tests\Support;

use App\Models\AppSetting;
use App\Support\ChirpStack\Proto as P;
use Illuminate\Support\Facades\Http;

/** A fake ChirpStack gRPC-web server for tests: known devices and gateways, and a record of every call. */
class FakeChirpStack
{
    public array $devices = ['004a7701240c2033' => 'Kalahari 0026230012', '8695311001828500' => 'Honeywell'];

    public array $gateways = ['c0ba1ffffe055afa' => 'UG67 Leeroy HQ'];

    public array $calls = [];

    public bool $refuseKeys = false;

    public const PROFILE = '11111111-1111-4111-8111-111111111111';

    public const PROFILE_C = '22222222-2222-4222-8222-222222222222';

    public const APP = '33333333-3333-4333-8333-333333333333';

    public const TENANT = '44444444-4444-4444-8444-444444444444';

    public static function install(): self
    {
        AppSetting::put('chirpstack', ['url' => 'https://cs.example', 'token' => 'test-token', 'tenant_id' => self::TENANT, 'application_id' => self::APP]);
        $f = new self;
        Http::fake(['cs.example/*' => fn ($req) => $f->handle($req)]);

        return $f;
    }

    private static function ok(string $msg = '')
    {
        return Http::response("\x00".pack('N', strlen($msg)).$msg."\x80".pack('N', 15)."grpc-status:0\r\n", 200, ['Content-Type' => 'application/grpc-web+proto']);
    }

    private static function fail(int $code, string $text)
    {
        return Http::response('', 200, ['grpc-status' => (string) $code, 'grpc-message' => rawurlencode($text)]);
    }

    public function handle($req)
    {
        $method = substr(parse_url($req->url(), PHP_URL_PATH), 1);
        $body = substr($req->body(), 5);
        $m = P::decode($body);
        $this->calls[] = [$method, $m, $req->header('Authorization')[0] ?? ''];
        switch ($method) {
            case 'api.DeviceProfileService/List':
                $p = fn ($id, $name, $mac, $c) => P::bytes(2, P::str(1, $id).P::str(4, $name).P::uint(5, 0).P::uint(6, $mac).P::bool(8, true).P::bool(10, $c));

                return self::ok(P::uint(1, 2).$p(self::PROFILE, 'SH Kalahari', 2, false).$p(self::PROFILE_C, 'Valve meter class C', 3, true));
            case 'api.ApplicationService/List':
                return self::ok(P::uint(1, 1).P::bytes(2, P::str(1, self::APP).P::str(4, 'Amplified IoT Water Meters')));
            case 'api.GatewayService/List':
                $out = P::uint(1, count($this->gateways));
                foreach ($this->gateways as $id => $n) {
                    $out .= P::bytes(2, P::str(1, self::TENANT).P::str(2, $id).P::str(3, $n));
                }

                return self::ok($out);
            case 'api.DeviceService/Get':
                $eui = P::getStr($m, 1);

                return isset($this->devices[$eui]) ? self::ok(P::bytes(1, P::str(1, $eui).P::str(2, $this->devices[$eui]).P::str(4, self::APP).P::str(5, self::PROFILE))) : self::fail(5, 'Object does not exist');
            case 'api.GatewayService/Get':
                return isset($this->gateways[P::getStr($m, 1)]) ? self::ok(P::bytes(1, P::str(1, P::getStr($m, 1)))) : self::fail(5, 'Object does not exist');
            case 'api.GatewayService/Create':
                $g = P::getAll($m, 1)[0];
                $this->gateways[P::getStr($g, 1)] = P::getStr($g, 2);

                return self::ok();
            case 'api.DeviceService/Create':
                $d = P::getAll($m, 1)[0];
                $this->devices[P::getStr($d, 1)] = P::getStr($d, 2);

                return self::ok();
            case 'api.DeviceService/CreateKeys':
                return $this->refuseKeys ? self::fail(3, 'invalid key') : self::ok();
            case 'api.DeviceService/Delete':
                unset($this->devices[P::getStr($m, 1)]);

                return self::ok();
        }

        return self::fail(12, 'unimplemented '.$method);
    }

    public function methods(): array
    {
        return array_column($this->calls, 0);
    }
}
