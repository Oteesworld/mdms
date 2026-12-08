<?php

namespace App\Support\ChirpStack;

use App\Models\NetworkChange;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\ValidationException;

/** Adds devices and gateways to ChirpStack for Mowana's forms, checks the chosen profile and application, and records each change. */
class Registrar
{
    public function __construct(private Client $cs) {}

    /** Device profiles, applications and gateways for the forms (cached for a minute). */
    public function options(): array
    {
        return Cache::remember('cs:options:'.md5(json_encode(Client::settings())), 60, function () {
            $profiles = $this->cs->deviceProfiles();
            usort($profiles, fn ($a, $b) => [$a['region'] !== 'EU868', $a['name'], $a['mac']] <=> [$b['region'] !== 'EU868', $b['name'], $b['mac']]);

            return ['profiles' => $profiles, 'applications' => $this->cs->applications(), 'gateways' => $this->cs->gateways(),
                'defaultApplication' => Client::settings()['application_id'] ?? null];
        });
    }

    public static function forget(): void
    {
        Cache::forget('cs:options:'.md5(json_encode(Client::settings())));
    }

    /** @return array the chosen device profile, after checking the profile, application and device class */
    public function checkDevice(array $d, string $field = 'cs_device_profile_id'): array
    {
        $o = $this->wrap(fn () => $this->options(), $field);
        $profile = collect($o['profiles'])->firstWhere('id', $d['cs_device_profile_id']);
        if (! $profile) {
            throw ValidationException::withMessages([$field => 'Choose a device profile from ChirpStack.']);
        }
        if (! collect($o['applications'])->firstWhere('id', $d['cs_application_id'])) {
            throw ValidationException::withMessages(['cs_application_id' => 'Choose a ChirpStack application.']);
        }
        if (! $profile['otaa']) {
            throw ValidationException::withMessages([$field => 'This device profile does not use OTAA join, so a JoinEUI and AppKey cannot be used with it.']);
        }
        if (($d['device_class'] ?? 'A') === 'C' && ! $profile['classC']) {
            throw ValidationException::withMessages(['device_class' => 'The '.$profile['name'].' profile does not support class C. Choose class A or another profile.']);
        }
        if ($existing = $this->wrap(fn () => $this->cs->device($d['dev_eui']), 'dev_eui')) {
            throw ValidationException::withMessages(['dev_eui' => 'ChirpStack already has a device with this DevEUI ('.($existing['name'] ?: 'no name').'). It was not added again.']);
        }

        return $profile;
    }

    public function createDevice(User $by, array $d, array $profile, string $name, string $description): void
    {
        $this->wrap(fn () => $this->cs->createDevice([
            'dev_eui' => $d['dev_eui'], 'name' => $name, 'description' => $description, 'application_id' => $d['cs_application_id'],
            'device_profile_id' => $profile['id'], 'join_eui' => $d['join_eui'], 'app_key' => $d['app_key'], 'tags' => ['source' => 'mowana'],
        ]), 'dev_eui');
        NetworkChange::create(['user_id' => $by->id, 'action' => 'device.create', 'object_id' => strtolower($d['dev_eui']), 'name' => $name,
            'detail' => ['profile' => $profile['name'].' · '.$profile['region'], 'application' => $d['cs_application_id']]]);
    }

    /** A DevEUI typed into a form that should already be in ChirpStack. */
    public function requireExisting(string $devEui, string $field = 'dev_eui'): array
    {
        $dev = $this->wrap(fn () => $this->cs->device($devEui), $field);
        if (! $dev) {
            throw ValidationException::withMessages([$field => 'ChirpStack has no device '.strtoupper($devEui).'. Choose “Register in ChirpStack” to add it.']);
        }

        return $dev;
    }

    public function createGateway(User $by, array $g): void
    {
        if ($this->wrap(fn () => $this->cs->gatewayExists($g['gateway_id']), 'gateway_id')) {
            throw ValidationException::withMessages(['gateway_id' => 'ChirpStack already has a gateway with this ID. It was not added again.']);
        }
        $this->wrap(fn () => $this->cs->createGateway($g), 'gateway_id');
        NetworkChange::create(['user_id' => $by->id, 'action' => 'gateway.create', 'object_id' => strtolower($g['gateway_id']), 'name' => $g['name'],
            'detail' => ['latitude' => $g['latitude'], 'longitude' => $g['longitude'], 'stats_interval' => $g['stats_interval'] ?? 30]]);
        self::forget();
    }

    /** Turns a ChirpStack failure into a form error the user can read. */
    private function wrap(callable $fn, string $field)
    {
        try {
            return $fn();
        } catch (ChirpStackException $e) {
            throw ValidationException::withMessages([$field => $e->getCode() === 6 ? 'ChirpStack already has this ID. It was not added again.' : $e->friendly()]);
        }
    }
}
