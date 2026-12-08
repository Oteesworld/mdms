<?php

namespace Tests\Feature;

use App\Models\CustomerAccount;
use App\Models\Module;
use App\Models\Role;
use App\Models\User;
use App\Support\Access;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class MowanaTest extends TestCase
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

    private function make(string $role, array $extra = []): User
    {
        Access::forget();

        return User::create(array_merge(['name' => ucfirst($role).' User', 'email' => $role.uniqid().'@example.test', 'password' => 'password-123456',
            'role_id' => Role::where('slug', $role)->value('id'), 'status' => 'active'], $extra));
    }

    public function test_guests_are_sent_to_sign_in_and_api_says_401(): void
    {
        $this->get('/')->assertRedirect('/login');
        $this->getJson('/api/bootstrap')->assertStatus(401);
        $this->get('/login')->assertOk()->assertSee('Sign in');
    }

    public function test_seed_matches_the_live_app(): void
    {
        $this->assertSame(9, Module::count());
        $this->assertTrue(User::where('email', 'l.kgosi@amplifiediot.co.bw')->exists());
        $this->assertSame('suspended', User::where('email', 'a.dube@wuc.co.bw')->value('status'));
        $this->assertTrue(CustomerAccount::where('name', 'Leeroy Systems')->first()->meters()->where('dev_eui', '004a7701240c2033')->exists());
        $this->seed(); // running again keeps everything as it is
        $this->assertSame(9, User::count()); // 8 live staff + the admin
    }

    public function test_sign_in_works_and_wrong_password_and_suspension_are_refused(): void
    {
        $this->post('/login', ['email' => 'admin@example.test', 'password' => 'nope'])->assertSessionHasErrors('email');
        $this->assertGuest();
        $this->post('/login', ['email' => 'admin@example.test', 'password' => 'correct-horse-battery'])->assertRedirect('/');
        $this->assertAuthenticated();
        $this->post('/logout')->assertRedirect('/login');

        $u = $this->make('ops', ['status' => 'suspended']);
        $this->post('/login', ['email' => $u->email, 'password' => 'password-123456'])->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_sign_in_is_rate_limited(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->post('/login', ['email' => 'admin@example.test', 'password' => 'wrong']);
        }
        $this->post('/login', ['email' => 'admin@example.test', 'password' => 'correct-horse-battery'])->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_app_page_gets_the_users_data_injected(): void
    {
        $this->actingAs($this->admin())->get('/')->assertOk()
            ->assertSee('window.__MOWANA__', false)->assertSee('/mowana.js', false)->assertSee('Leeroy MDMS', false);
        $v = $this->make('vendor');
        $boot = $this->actingAs($v)->getJson('/api/bootstrap')->assertOk()->json();
        $this->assertSame(['dash', 'domestic', 'business', 'meters'], $boot['screens']);
        $this->assertArrayNotHasKey('users', $boot);
        $this->actingAs($v)->get('/Database%20Schema.dc.html')->assertForbidden();
    }

    public function test_admin_manages_users_and_others_cannot(): void
    {
        $finance = Role::where('slug', 'finance')->value('id');
        $r = $this->actingAs($this->admin())->postJson('/api/admin/users', ['name' => 'New Person', 'email' => 'New@Example.test', 'role_id' => $finance, 'status' => 'active', 'password' => 'long-enough-pw'])->assertCreated();
        $id = $r->json('id');
        $this->assertSame('new@example.test', $r->json('email'));
        $this->actingAs($this->admin())->putJson("/api/admin/users/$id", ['name' => 'New Person', 'email' => 'new@example.test', 'role_id' => $finance, 'status' => 'suspended'])->assertOk()->assertJson(['status' => 'suspended']);
        $this->actingAs($this->admin())->deleteJson("/api/admin/users/$id")->assertOk();

        $ops = $this->make('ops');
        $this->actingAs($ops)->postJson('/api/admin/users', ['name' => 'X', 'email' => 'x@example.test', 'role_id' => $finance, 'status' => 'active', 'password' => 'long-enough-pw'])->assertForbidden();
    }

    public function test_admin_cannot_lock_everyone_out(): void
    {
        $a = $this->admin();
        $this->actingAs($a)->putJson("/api/admin/users/{$a->id}", ['name' => $a->name, 'email' => $a->email, 'role_id' => Role::where('slug', 'ops')->value('id'), 'status' => 'active'])->assertStatus(422);
        $this->actingAs($a)->deleteJson("/api/admin/users/{$a->id}")->assertStatus(422);
        $this->actingAs($a)->putJson('/api/admin/roles/'.Role::where('slug', 'admin')->value('id'), ['levels' => ['users.manage' => 0]])->assertStatus(422);
    }

    public function test_role_matrix_changes_what_a_user_can_open(): void
    {
        $v = $this->make('vendor');
        $role = Role::where('slug', 'vendor')->first();
        $this->actingAs($this->admin())->putJson("/api/admin/roles/{$role->id}", ['levels' => ['screen.reports' => 2, 'screen.meters' => 0, 'reports.export' => 1]])->assertOk();
        Access::forget();
        $boot = $this->actingAs($v->fresh())->getJson('/api/bootstrap')->json();
        $this->assertContains('reports', $boot['screens']);
        $this->assertNotContains('meters', $boot['screens']);
        $this->assertSame(1, $boot['perms']['reports.export']);

        $new = $this->actingAs($this->admin())->postJson('/api/admin/roles', ['name' => 'Auditor', 'copy_from' => $role->id])->assertCreated();
        $this->assertSame(1, $new->json('levels')['reports.export']);
        $this->actingAs($this->admin())->deleteJson('/api/admin/roles/'.$new->json('id'))->assertOk();
        $this->actingAs($this->admin())->deleteJson('/api/admin/roles/'.Role::where('slug', 'customer')->value('id'))->assertStatus(422);
    }

    public function test_switching_a_module_off_hides_its_screens(): void
    {
        $ops = $this->make('ops');
        $this->assertContains('gateways', $this->actingAs($ops)->getJson('/api/bootstrap')->json('screens'));
        $this->actingAs($this->admin())->putJson('/api/admin/modules/lns', ['enabled' => false])->assertOk();
        Access::forget();
        $screens = $this->actingAs($ops->fresh())->getJson('/api/bootstrap')->json('screens');
        $this->assertNotContains('gateways', $screens);
        $this->assertNotContains('network', $screens);
    }

    public function test_customer_portal_account_login_and_meter_isolation(): void
    {
        Http::fake(['live.example/*' => Http::response(['device' => ['devEui' => '004a7701240c2033']], 200)]);
        $acc = $this->actingAs($this->admin())->postJson('/api/admin/accounts', [
            'account_no' => 'DOM-1', 'name' => 'Tenant One', 'kind' => 'domestic', 'relationship' => 'tenant',
            'meters' => [['dev_eui' => '8695311001828500', 'label' => 'Home', 'link' => 'occupant', 'can_vend' => true]],
            'login' => ['name' => 'Tenant One', 'email' => 'tenant@example.test', 'password' => 'tenant-password'],
        ])->assertCreated()->json();
        $this->assertSame('tenant@example.test', $acc['logins'][0]['email']);
        $this->app['auth']->forgetGuards();

        $this->post('/login', ['email' => 'tenant@example.test', 'password' => 'tenant-password'])->assertRedirect('/');
        $boot = $this->getJson('/api/bootstrap')->assertOk()->json();
        $this->assertSame(['portal'], $boot['screens']);
        $this->assertSame('DOM-1', $boot['account']['accountNo']);
        $this->getJson('/api/devices/8695311001828500')->assertOk();
        $this->getJson('/api/devices/004a7701240c2033')->assertForbidden();
        $this->getJson('/api/gateways')->assertForbidden();
        $this->getJson('/api/admin/users')->assertForbidden();
        $this->get('/Meter%20Platform.dc.html')->assertRedirect('/');

        // switching the portal module off signs customers out
        Module::where('key', 'portal')->update(['enabled' => false]);
        Access::forget();
        $this->getJson('/api/bootstrap')->assertStatus(401);
    }

    public function test_live_data_is_forwarded_read_only_with_whitelisted_query(): void
    {
        Http::fake(['live.example/*' => Http::response(['gateways' => [['id' => 'a']]], 200)]);
        $this->actingAs($this->admin())->getJson('/api/gateways')->assertOk()->assertJson(['gateways' => [['id' => 'a']]]);
        $this->actingAs($this->admin())->getJson('/api/devices/004A7701240C2033/consumption?unit=day&count=30&evil=../x')->assertOk();
        Http::assertSent(fn ($req) => $req->method() === 'GET' && $req->url() === 'https://live.example/api/devices/004a7701240c2033/consumption?count=30&unit=day');
        Http::assertNotSent(fn ($req) => $req->method() !== 'GET');
    }

    public function test_live_api_outage_returns_a_clear_error(): void
    {
        Http::fake(['live.example/*' => fn () => throw new \Illuminate\Http\Client\ConnectionException('down')]);
        $this->actingAs($this->admin())->getJson('/api/gateways')->assertStatus(502)->assertJson(['error' => 'Could not reach the live MDMS API.']);
    }

    public function test_api_writes_need_csrf_outside_tests(): void
    {
        $this->assertTrue(in_array(\Illuminate\Foundation\Http\Middleware\PreventRequestForgery::class, app(\Illuminate\Contracts\Http\Kernel::class)->getMiddlewareGroups()['web']));
    }
}
