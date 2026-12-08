<?php

namespace Tests\Feature;

use App\Models\BulkMeter;
use App\Models\CustomerMeter;
use App\Models\Meter;
use App\Models\NetworkChange;
use App\Models\Role;
use App\Models\User;
use App\Support\Access;
use App\Support\ChirpStack\Proto;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\FakeChirpStack as Fake;
use Tests\TestCase;

/** Adding gateways and meters to ChirpStack from Mowana's forms (against a fake ChirpStack). */
class ChirpStackTest extends TestCase
{
    use RefreshDatabase;

    private Fake $cs;

    protected function setUp(): void
    {
        parent::setUp();
        config(['mowana.admin.email' => 'admin@example.test', 'mowana.admin.password' => 'correct-horse-battery', 'mowana.live_api' => 'https://live.example']);
        $this->seed();
        Access::forget();
        $this->cs = Fake::install();
    }

    private function admin(): User
    {
        return User::where('email', 'admin@example.test')->first();
    }

    private function make(string $role): User
    {
        Access::forget();

        return User::create(['name' => ucfirst($role).' User', 'email' => $role.uniqid().'@example.test', 'password' => 'password-123456',
            'role_id' => Role::where('slug', $role)->value('id'), 'status' => 'active']);
    }

    private function meter(array $o = []): array
    {
        return array_merge(['serial' => 'WM-104882', 'sts_no' => '04100012345', 'meter_class' => 'Domestic', 'size' => 'DN15', 'tariff' => 'Domestic Band 2',
            'dev_eui' => 'A8:40:41:9B:2C:7D:1F:06', 'join_eui' => '70B3D57ED0000000', 'app_key' => str_repeat('2B7E1516', 4), 'device_class' => 'A',
            'cs_application_id' => Fake::APP, 'cs_device_profile_id' => Fake::PROFILE, 'latitude' => -24.6273, 'longitude' => 25.942, 'suburb' => 'Block 8'], $o);
    }

    public function test_form_options_come_from_chirpstack(): void
    {
        $o = $this->actingAs($this->make('field'))->getJson('/api/chirpstack/options')->assertOk()->json();
        $this->assertSame(['SH Kalahari', 'Valve meter class C'], array_column($o['profiles'], 'name'));
        $this->assertSame('EU868', $o['profiles'][0]['region']);
        $this->assertSame('1.0.2', $o['profiles'][0]['mac']);
        $this->assertTrue($o['profiles'][1]['classC']);
        $this->assertSame('Amplified IoT Water Meters', $o['applications'][0]['name']);
        $this->assertSame('UG67 Leeroy HQ', $o['gateways'][0]['name']);
        $this->assertSame('Bearer test-token', $this->cs->calls[0][2]);
    }

    public function test_adding_a_meter_creates_the_device_and_its_key_in_chirpstack(): void
    {
        $this->actingAs($this->make('vendor'))->postJson('/api/meters', $this->meter())->assertStatus(403);
        $this->actingAs($this->admin())->postJson('/api/meters', $this->meter(['cs_device_profile_id' => null]))->assertStatus(422)->assertJsonValidationErrors('cs_device_profile_id');
        $this->assertNotContains('api.DeviceService/Create', $this->cs->methods());

        $acct = \App\Models\CustomerAccount::first();
        $j = $this->actingAs($this->make('field'))->postJson('/api/meters', $this->meter(['customer_account_id' => $acct->id]))->assertStatus(201)->json();
        $this->assertSame('a840419b2c7d1f06', $j['devEui']);
        $this->assertStringStartsWith('SH Kalahari · EU868', $j['profile']);
        $create = collect($this->cs->calls)->firstWhere(0, 'api.DeviceService/Create');
        $dev = Proto::getAll($create[1], 1)[0];
        $this->assertSame(['a840419b2c7d1f06', 'WM-104882', Fake::APP, Fake::PROFILE, '70b3d57ed0000000'],
            [Proto::getStr($dev, 1), Proto::getStr($dev, 2), Proto::getStr($dev, 4), Proto::getStr($dev, 5), Proto::getStr($dev, 10)]);
        $keys = Proto::getAll(collect($this->cs->calls)->firstWhere(0, 'api.DeviceService/CreateKeys')[1], 1)[0];
        $this->assertSame(strtolower(str_repeat('2B7E1516', 4)), Proto::getStr($keys, 2)); // AppKey (nwk_key for LoRaWAN 1.0.x)
        $this->assertStringNotContainsString('2b7e1516', json_encode(Meter::first()->getAttributes())); // the key is not kept in Mowana
        $this->assertTrue(CustomerMeter::where('customer_account_id', $acct->id)->where('dev_eui', 'a840419b2c7d1f06')->exists());
        $this->assertSame('device.create', NetworkChange::first()->action);

        // the same DevEUI again, and one ChirpStack already has
        $this->actingAs($this->admin())->postJson('/api/meters', $this->meter(['serial' => 'WM-2']))->assertStatus(422)->assertJsonValidationErrors('dev_eui');
        $this->actingAs($this->admin())->postJson('/api/meters', $this->meter(['serial' => 'WM-3', 'dev_eui' => '004a7701240c2033']))->assertStatus(422)
            ->assertJsonFragment(['dev_eui' => ['ChirpStack already has a device with this DevEUI (Kalahari 0026230012). It was not added again.']]);
    }

    public function test_class_c_needs_a_class_c_profile_and_a_refused_key_leaves_nothing_behind(): void
    {
        $this->actingAs($this->admin())->postJson('/api/meters', $this->meter(['device_class' => 'C']))->assertStatus(422)->assertJsonValidationErrors('device_class');
        $this->cs->refuseKeys = true;
        $this->actingAs($this->admin())->postJson('/api/meters', $this->meter())->assertStatus(422)->assertJsonValidationErrors('dev_eui');
        $this->assertSame(0, Meter::count());
        $this->assertArrayNotHasKey('a840419b2c7d1f06', $this->cs->devices); // created, then removed again
        $this->assertContains('api.DeviceService/Delete', $this->cs->methods());
        $this->assertSame(0, NetworkChange::count());
    }

    public function test_adding_a_gateway_creates_it_in_chirpstack(): void
    {
        $gw = ['gateway_id' => 'C0BA1FFFFE055B01', 'name' => 'UG67 Block 8 Reservoir', 'latitude' => -24.6273, 'longitude' => 25.942, 'altitude' => 1010, 'stats_interval' => 30, 'site' => 'Block 8'];
        $this->actingAs($this->make('field'))->postJson('/api/gateways', $gw)->assertStatus(403); // field: gateways limited only
        $this->actingAs($this->admin())->postJson('/api/gateways', array_merge($gw, ['gateway_id' => 'xyz']))->assertStatus(422)->assertJsonValidationErrors('gateway_id');
        $this->actingAs($this->admin())->postJson('/api/gateways', array_merge($gw, ['gateway_id' => 'c0ba1ffffe055afa']))->assertStatus(422)->assertJsonValidationErrors('gateway_id');
        $this->actingAs($this->admin())->postJson('/api/gateways', $gw)->assertStatus(201);
        $g = Proto::getAll(collect($this->cs->calls)->firstWhere(0, 'api.GatewayService/Create')[1], 1)[0];
        $this->assertSame(['c0ba1ffffe055b01', 'UG67 Block 8 Reservoir', Fake::TENANT, 30], [Proto::getStr($g, 1), Proto::getStr($g, 2), Proto::getStr($g, 5), Proto::getInt($g, 8)]);
        $loc = Proto::decode($g[4][0][1]);
        $this->assertEqualsWithDelta(-24.6273, Proto::getDouble($loc, 1), 1e-9);
        $this->assertSame(1, NetworkChange::where('action', 'gateway.create')->count());
        $this->assertCount(1, $this->actingAs($this->admin())->getJson('/api/chirpstack/changes')->json());
    }

    public function test_bulk_meter_can_register_a_new_device_or_link_an_existing_one(): void
    {
        $base = ['meter_no' => 'BM-1', 'name' => 'Block 8 inlet', 'role' => 'dma_inlet', 'size' => 'DN150', 'meter_type' => 'Woltman', 'status' => 'pending'];
        $this->actingAs($this->admin())->postJson('/api/bulk-meters', $base + ['dev_eui' => '0102030405060708', 'cs_mode' => 'existing'])->assertStatus(422)->assertJsonValidationErrors('dev_eui');
        $this->actingAs($this->admin())->postJson('/api/bulk-meters', $base + ['dev_eui' => '0102030405060708', 'cs_mode' => 'register'])->assertStatus(422)
            ->assertJsonValidationErrors(['cs_device_profile_id', 'join_eui', 'app_key']);
        $this->actingAs($this->admin())->postJson('/api/bulk-meters', $base + ['dev_eui' => '0102030405060708', 'cs_mode' => 'register', 'cs_device_profile_id' => Fake::PROFILE,
            'cs_application_id' => Fake::APP, 'join_eui' => '70b3d57ed0000000', 'app_key' => str_repeat('ab', 16)])->assertStatus(201)->assertJson(['profile' => 'SH Kalahari · EU868 · 1.0.2']);
        $this->assertArrayHasKey('0102030405060708', $this->cs->devices);
        $this->actingAs($this->admin())->postJson('/api/bulk-meters', array_merge($base, ['meter_no' => 'BM-2', 'dev_eui' => '8695311001828500', 'cs_mode' => 'existing']))->assertStatus(201);
        $this->assertSame(Fake::PROFILE, BulkMeter::where('meter_no', 'BM-2')->value('cs_device_profile_id'));
        $this->assertSame(1, NetworkChange::count()); // only the registered one changed ChirpStack
    }

    public function test_chirpstack_settings_keep_the_key_secret(): void
    {
        $this->actingAs($this->make('ops'))->putJson('/api/admin/chirpstack', ['url' => 'https://cs.example'])->assertStatus(403);
        $this->actingAs($this->admin())->putJson('/api/admin/chirpstack', ['url' => 'http://insecure.example', 'tenant_id' => Fake::TENANT])->assertStatus(422);
        $j = $this->actingAs($this->admin())->putJson('/api/admin/chirpstack', ['url' => 'https://cs.example/', 'token' => '', 'tenant_id' => Fake::TENANT])->assertOk()->json();
        $this->assertSame(['configured' => true, 'url' => 'https://cs.example', 'hasToken' => true, 'tenantId' => Fake::TENANT, 'applicationId' => ''], $j);
        $this->assertStringNotContainsString('test-token', (string) \DB::table('app_settings')->where('key', 'chirpstack')->value('value'));
        $this->assertStringNotContainsString('test-token', $this->actingAs($this->admin())->getJson('/api/bootstrap')->getContent());
        $this->actingAs($this->admin())->postJson('/api/admin/chirpstack/test')->assertOk()->assertJson(['profiles' => 2, 'applications' => 1, 'gateways' => 1]);
    }

    public function test_without_settings_the_forms_say_chirpstack_is_not_connected(): void
    {
        \App\Models\AppSetting::where('key', 'chirpstack')->delete();
        $this->actingAs($this->admin())->getJson('/api/chirpstack/options')->assertStatus(409)->assertJson(['configured' => false]);
        $this->actingAs($this->admin())->postJson('/api/meters', $this->meter())->assertStatus(422);
        $this->assertSame(0, Meter::count());
    }
}
