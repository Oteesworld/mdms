<?php

namespace Tests\Feature;

use App\Models\CustomerAccount;
use App\Models\DeviceFrame;
use App\Models\Role;
use App\Models\User;
use App\Support\Access;
use App\Support\LiveApi;
use App\Support\Meters\Lesira;
use App\Support\Meters\LesiraMeters;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/** Lesira SPMC meter 9CD9CB00000344B0: Mowana decodes its frames and works out consumption (real frames, 7-9 Dec 2026). */
class LesiraTest extends TestCase
{
    use RefreshDatabase;

    private const EUI = '9cd9cb00000344b0';

    private const FRAMES = [
        ['2026-12-07T15:58:26.970+00:00', 59, 21, '01000000000000000000000000000000000000000000000000'],
        ['2026-12-07T15:59:27.050+00:00', 119, 22, '0589f1166b9a6c8069032fb9241b110d15406561a06930243cd030a52c1b4700bf9e1c'],
        ['2026-12-07T23:28:06.551+00:00', 60, 23, '06870000007f48176bb9010000000000000000ba00000000006417'],
        ['2026-12-07T23:30:06.627+00:00', 225, 24, '00000000071500000000'],
        ['2026-12-07T23:31:06.698+00:00', 59, 25, '01000100000005010609060006000706483b00000000000000'],
        ['2026-12-08T06:19:29.555+00:00', 61, 26, '068700000019bb176b19020000000000000000ba0000000000641e'],
        ['2026-12-09T02:13:20.813+00:00', 60, 27, '0687000000ff99186b1c03000000000000000063a00b0000006416'],
        ['2026-12-09T02:15:20.891+00:00', 225, 28, '00000000071500000000'],
        ['2026-12-09T02:16:20.963+00:00', 59, 29, '0100000000000008080f0906002b36354a3900000000000000'],
        ['2026-12-09T22:32:43.801+00:00', 60, 30, '06870000007feb196be2030000000000000000c63006ba0000641a'],
        ['2026-12-09T22:34:43.879+00:00', 225, 31, '00000000071500000000'],
        ['2026-12-09T22:35:43.953+00:00', 59, 32, '01000100000000060713040317001333221f00000000000000'],
    ];

    protected function setUp(): void
    {
        parent::setUp();
        config(['mowana.admin.email' => 'admin@example.test', 'mowana.admin.password' => 'correct-horse-battery',
            'mowana.live_api' => 'https://live.example', 'mowana.live_cache_seconds' => 0]);
        $this->seed();
        Access::forget();
        Carbon::setTestNow('2026-12-10 08:00:00'); // 10:00 in Gaborone
        $events = array_map(fn ($f) => ['type' => 'up', 'time' => $f[0], 'fPort' => $f[1], 'fCnt' => $f[2], 'dataHex' => $f[3], 'object' => ['decoded' => false],
            'rx' => [['gatewayId' => 'c0ba1ffffe055afa', 'rssi' => -97, 'snr' => 7.5]]], array_reverse(self::FRAMES));
        Http::fake(['live.example/api/devices/'.self::EUI => Http::response(['device' => ['devEui' => self::EUI, 'name' => 'Lesira', 'lastSeenAt' => '2026-12-09T22:35:43Z',
            'deviceProfile' => ['name' => 'Lesira'], 'tags' => ['serial' => 'SPMC270002141927', 'model' => 'Lesira'], 'deviceStatus' => []], 'events' => $events])]);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_decodes_midnight_and_live_frames(): void
    {
        $m = Lesira::decode(60, '0687000000ff99186b1c03000000000000000063a00b0000006416');
        $this->assertTrue($m['decoded']);
        $this->assertSame(796, $m['reading_l']);
        $this->assertSame('2026-12-08T21:59:59Z', $m['meterTime']); // 23:59:59 local
        $this->assertSame(100, $m['battery_pct']);
        $this->assertSame(22, $m['temperature_c']);
        $live = Lesira::decode(61, '068700000019bb176b19020000000000000000ba0000000000641e');
        $this->assertSame(['live', 537, '2026-12-08 08:08:57'], [$live['kind'], $live['reading_l'], $live['meterTimeLocal']]);
        $this->assertFalse(Lesira::decode(119, '0589f1')['decoded']);
        $this->assertSame('Come back (acknowledgement)', Lesira::decode(225, '00')['frame']);
    }

    public function test_profile_and_consumption_for_staff(): void
    {
        $admin = User::where('email', 'admin@example.test')->first();
        $d = $this->actingAs($admin)->getJson('/api/devices/'.strtoupper(self::EUI))->assertOk()->json();
        $this->assertSame(994, $d['lesira']['reading']['litres']);
        $this->assertSame(198, $d['lesira']['yesterdayL']);
        $this->assertSame(100, $d['lesira']['batteryPct']);
        $this->assertSame(26, $d['lesira']['temperatureC']);
        $this->assertSame(277, $d['lesira']['avgDayL']); // (355 + 198) / 2, rounded
        $this->assertTrue(collect($d['events'])->contains(fn ($e) => ($e['object']['reading_l'] ?? null) === 994));
        $this->assertSame(12, DeviceFrame::count());

        // collecting again stores nothing twice
        $this->actingAs($admin)->getJson('/api/devices/'.self::EUI)->assertOk();
        $this->assertSame(12, DeviceFrame::count());

        $day = $this->actingAs($admin)->getJson('/api/devices/'.self::EUI.'/consumption?unit=day&count=4')->assertOk()->json();
        $this->assertSame('mowana-lesira', $day['source']);
        $this->assertSame(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'], array_column($day['buckets'], 'start'));
        $this->assertSame([null, 355, 198, 0], array_column($day['buckets'], 'used_l'));
        $this->assertNull($d['lesira']['todayL']); // no reading since midnight yet
        $this->assertSame('waiting', $d['lesira']['todayState']);
        $this->assertSame(['no-data', 'exact', 'exact', 'so-far'], array_column($day['buckets'], 'state'));

        $iv = $this->actingAs($admin)->getJson('/api/devices/'.self::EUI.'/consumption?unit=interval&count=720')->assertOk()->json('intervals');
        $this->assertSame([96, 259, 198], array_column($iv, 'used_l'));
    }

    public function test_customer_summary_and_scheduled_collect(): void
    {
        $this->assertSame([self::EUI => 12], LesiraMeters::collectAll());
        $s = LiveApi::summary(self::EUI);
        $this->assertSame([0.994, 100, null], [$s['readingM3'], $s['batteryPct'], $s['creditL']]);

        $a = CustomerAccount::create(['account_no' => 'T-1', 'name' => 'Tenant', 'kind' => 'domestic', 'relationship' => 'tenant']);
        $a->meters()->create(['dev_eui' => self::EUI, 'label' => 'Flat A', 'link' => 'occupant', 'can_vend' => true]);
        $u = User::create(['name' => 'Tenant', 'email' => 't@example.test', 'password' => 'tenant-pass-1', 'status' => 'active',
            'role_id' => Role::where('is_customer', true)->value('id'), 'customer_account_id' => $a->id]);
        $this->actingAs($u)->getJson('/api/devices/'.self::EUI.'/consumption?unit=day&count=3')->assertOk()->assertJsonPath('buckets.1.used_l', 198);
        $this->actingAs($u)->getJson('/api/portal/meters/'.self::EUI.'/summary')->assertOk()->assertJsonPath('readingM3', 0.994);
        $this->actingAs($u)->getJson('/api/devices/8695311001828500/consumption?unit=day')->assertForbidden();
    }
}
