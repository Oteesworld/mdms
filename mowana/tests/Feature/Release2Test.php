<?php

namespace Tests\Feature;

use App\Models\BulkMeter;
use App\Models\CustomerAccount;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Support\Access;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** Password change and reset, email settings, client accounts under Clients, bulk meters, data pipeline. */
class Release2Test extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['mowana.admin.email' => 'admin@example.test', 'mowana.admin.password' => 'correct-horse-battery', 'mowana.live_api' => 'https://live.example']);
        $this->seed();
        Access::forget();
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

    public function test_a_user_changes_their_own_password(): void
    {
        $u = $this->make('vendor');
        $this->actingAs($u)->putJson('/api/me/password', ['current_password' => 'wrong-one-here', 'password' => 'brand-new-pass-1', 'password_confirmation' => 'brand-new-pass-1'])
            ->assertStatus(422)->assertJsonValidationErrors('current_password');
        $this->actingAs($u)->putJson('/api/me/password', ['current_password' => 'password-123456', 'password' => 'short', 'password_confirmation' => 'short'])
            ->assertStatus(422)->assertJsonValidationErrors('password');
        $this->actingAs($u)->putJson('/api/me/password', ['current_password' => 'password-123456', 'password' => 'brand-new-pass-1', 'password_confirmation' => 'brand-new-pass-1'])->assertOk();
        $this->assertTrue(Hash::check('brand-new-pass-1', $u->fresh()->password));
    }

    public function test_forgotten_password_is_reset_with_the_emailed_link(): void
    {
        Notification::fake();
        $u = $this->make('finance');
        $this->get('/login')->assertSee('Forgot your password?');
        $this->get('/forgot-password')->assertOk();
        // the same answer whether or not the email has an account
        $this->post('/forgot-password', ['email' => 'nobody@example.test'])->assertSessionHas('status');
        $this->post('/forgot-password', ['email' => strtoupper($u->email)])->assertSessionHas('status');
        $token = null;
        Notification::assertSentTo($u, ResetPassword::class, function ($n) use (&$token) { $token = $n->token; return true; });
        $this->get('/reset-password/'.$token.'?email='.urlencode($u->email))->assertOk()->assertSee('Choose a new password');
        $this->post('/reset-password', ['token' => 'bad', 'email' => $u->email, 'password' => 'another-pass-22', 'password_confirmation' => 'another-pass-22'])->assertSessionHasErrors('email');
        $this->post('/reset-password', ['token' => $token, 'email' => $u->email, 'password' => 'another-pass-22', 'password_confirmation' => 'another-pass-22'])->assertRedirect('/login');
        $this->post('/login', ['email' => $u->email, 'password' => 'another-pass-22'])->assertRedirect('/');
    }

    public function test_admin_issues_a_reset_link_and_others_cannot(): void
    {
        $u = $this->make('field');
        $this->actingAs($this->make('ops'))->postJson('/api/admin/users/'.$u->id.'/reset-link')->assertStatus(403);
        $j = $this->actingAs($this->admin())->postJson('/api/admin/users/'.$u->id.'/reset-link')->assertOk()->json();
        $this->assertStringContainsString('/reset-password/', $j['url']);
        $this->assertFalse($j['emailed']); // email is not set up
        auth()->logout();
        $token = basename(parse_url($j['url'], PHP_URL_PATH));
        $this->post('/reset-password', ['token' => $token, 'email' => $u->email, 'password' => 'given-by-admin-1', 'password_confirmation' => 'given-by-admin-1'])->assertRedirect('/login');
        $this->assertTrue(Hash::check('given-by-admin-1', $u->fresh()->password));
    }

    public function test_email_settings_are_saved_encrypted_and_never_returned(): void
    {
        $this->actingAs($this->make('ops'))->putJson('/api/admin/mail', ['host' => 'smtp.example.test', 'port' => 587, 'encryption' => 'tls', 'from_address' => 'a@b.test'])->assertStatus(403);
        $this->actingAs($this->admin())->putJson('/api/admin/mail', ['host' => 'smtp.example.test', 'port' => 587, 'encryption' => 'tls', 'username' => 'u', 'password' => 'smtp-secret', 'from_address' => 'no-reply@example.test'])
            ->assertOk()->assertJson(['configured' => true, 'hasPassword' => true])->assertJsonMissing(['password' => 'smtp-secret']);
        $this->assertStringNotContainsString('smtp-secret', (string) \DB::table('app_settings')->value('value'));
        // saving again without a password keeps the stored one
        $this->actingAs($this->admin())->putJson('/api/admin/mail', ['host' => 'smtp.example.test', 'port' => 465, 'encryption' => 'ssl', 'from_address' => 'no-reply@example.test'])->assertJson(['hasPassword' => true, 'port' => 465]);
        $boot = $this->actingAs($this->admin())->getJson('/api/bootstrap')->json('mail');
        $this->assertTrue($boot['configured']);
        $this->assertArrayNotHasKey('password', $boot);
    }

    public function test_client_accounts_show_under_their_clients_screen(): void
    {
        CustomerAccount::create(['account_no' => 'DOM-1', 'name' => 'Home Owner', 'kind' => 'domestic', 'relationship' => 'tenant']);
        CustomerAccount::create(['account_no' => 'GOV-1', 'name' => 'Ministry', 'kind' => 'government', 'relationship' => 'owner_occupier']);
        // vendor opens Domestic and Business, not Government; sees accounts but no portal logins
        $v = $this->actingAs($this->make('vendor'))->getJson('/api/bootstrap')->json('clients');
        $this->assertEqualsCanonicalizing(['Home Owner', 'Leeroy Systems'], array_column($v, 'name'));
        $this->assertArrayNotHasKey('logins', $v[0]);
        $a = $this->actingAs($this->admin())->getJson('/api/bootstrap')->json('clients');
        $this->assertCount(3, $a);
        $this->assertArrayHasKey('logins', $a[0]);
        // customers get no client list
        $acc = CustomerAccount::where('account_no', 'DOM-1')->first();
        $c = User::create(['name' => 'C', 'email' => 'c@example.test', 'password' => 'password-123456', 'role_id' => Role::where('slug', 'customer')->value('id'), 'status' => 'active', 'customer_account_id' => $acc->id]);
        Access::forget();
        $this->actingAs($c)->getJson('/api/bootstrap')->assertJsonMissingPath('clients');
    }

    public function test_bulk_meters_are_added_edited_and_imported_by_those_allowed(): void
    {
        $meter = ['meter_no' => 'BM-GAB-0142', 'name' => 'Block 8 reservoir outlet', 'role' => 'reservoir_outlet', 'size' => 'DN150', 'meter_type' => 'Woltman',
            'status' => 'pending', 'dev_eui' => '004A7701240C2033', 'latitude' => -24.6273, 'longitude' => 25.942, 'dma' => 'DMA-08'];
        \Tests\Support\FakeChirpStack::install(); // the DevEUI must be a device in ChirpStack
        $this->actingAs($this->make('viewer'))->postJson('/api/bulk-meters', $meter)->assertStatus(403); // sees bulk, cannot commission
        $this->actingAs($this->make('field'))->postJson('/api/bulk-meters', $meter)->assertStatus(201)->assertJson(['devEui' => '004a7701240c2033', 'roleLabel' => 'Reservoir outlet']);
        $this->actingAs($this->admin())->postJson('/api/bulk-meters', $meter)->assertStatus(422)->assertJsonValidationErrors(['meter_no', 'dev_eui']);
        $this->actingAs($this->admin())->postJson('/api/bulk-meters', ['meter_no' => 'X 1', 'name' => 'x', 'role' => 'nope', 'size' => 'DN15', 'meter_type' => 'x', 'status' => 'pending', 'latitude' => 5])
            ->assertStatus(422)->assertJsonValidationErrors(['meter_no', 'role', 'size', 'meter_type', 'longitude']);
        $m = BulkMeter::first();
        $this->actingAs($this->admin())->putJson('/api/bulk-meters/'.$m->id, array_merge($meter, ['status' => 'active']))->assertOk()->assertJson(['status' => 'active']);
        $rows = [['meter_no' => 'BM-1', 'name' => 'A', 'role' => 'dma_inlet', 'size' => 'DN100', 'meter_type' => 'Ultrasonic', 'status' => 'pending'],
            ['meter_no' => 'BM-2', 'name' => 'B', 'role' => 'dma_outlet', 'size' => 'DN80', 'meter_type' => 'Electromagnetic', 'status' => 'pending']];
        $this->actingAs($this->admin())->postJson('/api/bulk-meters/import', ['meters' => array_merge($rows, [['meter_no' => 'BM-1', 'name' => 'dup', 'role' => 'dma_inlet', 'size' => 'DN100', 'meter_type' => 'Woltman', 'status' => 'pending']])])
            ->assertStatus(422);
        $this->assertSame(1, BulkMeter::count()); // all or nothing
        $this->actingAs($this->admin())->postJson('/api/bulk-meters/import', ['meters' => $rows])->assertStatus(201)->assertJson(['created' => 2]);
        $this->assertCount(3, $this->actingAs($this->make('viewer'))->getJson('/api/bootstrap')->json('bulkMeters'));
        $this->actingAs($this->make('vendor'))->getJson('/api/bulk-meters')->assertStatus(403); // no bulk screen
        $this->actingAs($this->admin())->deleteJson('/api/bulk-meters/'.$m->id)->assertOk();
        $this->assertSame(2, BulkMeter::count());
    }

    public function test_data_pipeline_screen_is_granted_and_added_to_existing_roles(): void
    {
        $this->assertContains('mdm', $this->actingAs($this->make('ops'))->getJson('/api/bootstrap')->json('screens'));
        $this->assertNotContains('mdm', $this->actingAs($this->make('vendor'))->getJson('/api/bootstrap')->json('screens'));
        // an older database without the screen: seeding again adds it to the built-in roles that should have it
        Permission::where('key', 'screen.mdm')->delete();
        $this->seed();
        Access::forget();
        $this->assertSame(2, Role::where('slug', 'viewer')->first()->levels()['screen.mdm'] ?? 0);
        $this->assertArrayNotHasKey('screen.mdm', Role::where('slug', 'vendor')->first()->levels());
        $this->actingAs($this->admin())->get('/')->assertOk()->assertSee('Data pipeline');
    }
}
