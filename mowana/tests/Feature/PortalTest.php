<?php

namespace Tests\Feature;

use App\Models\CustomerAccount;
use App\Models\CustomerMeter;
use App\Models\KycRequest;
use App\Models\Meter;
use App\Models\PortalAlert;
use App\Models\Purchase;
use App\Models\Role;
use App\Models\SmsMessage;
use App\Models\SupportTicket;
use App\Models\Tenancy;
use App\Models\User;
use App\Support\Access;
use App\Support\Portal\BalanceAlerts;
use App\Support\Portal\Integrations;
use App\Support\Portal\Tenancies;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/** myaccount: sign-in, KYC requests, buying water, landlord tenants, alerts, support tickets. */
class PortalTest extends TestCase
{
    use RefreshDatabase;

    private const HOUSE = '8695311001828500';

    private const FLAT = '004a7701240c2033';

    protected function setUp(): void
    {
        parent::setUp();
        config(['mowana.admin.email' => 'admin@example.test', 'mowana.admin.password' => 'correct-horse-battery',
            'mowana.live_api' => 'https://live.example', 'mowana.portal_host' => 'myaccount.example.test', 'mowana.live_cache_seconds' => 0]);
        $this->seed();
        Access::forget();
    }

    private function admin(): User
    {
        return User::where('email', 'admin@example.test')->first();
    }

    /** A landlord with two properties (one with an STS number in Assets, one linked only) and a login. */
    private function landlord(): User
    {
        $a = CustomerAccount::create(['account_no' => 'LL-1', 'name' => 'Mpho Sebego', 'kind' => 'domestic', 'relationship' => 'landlord', 'phone' => '+26771000001',
            'id_type' => 'omang', 'id_number' => '123456789']);
        $a->meters()->create(['dev_eui' => self::HOUSE, 'label' => 'House', 'plot' => 'Plot 1, Block 8', 'link' => 'owner', 'can_vend' => true]);
        $a->meters()->create(['dev_eui' => self::FLAT, 'sts_no' => '04100099887', 'label' => 'Flat A', 'plot' => 'Plot 2, Block 8', 'link' => 'owner', 'can_vend' => true]);
        Meter::create(['serial' => 'WM-900123', 'sts_no' => '04100012345', 'dev_eui' => self::HOUSE, 'meter_class' => 'Domestic', 'size' => 'DN15', 'model' => 'x',
            'tariff' => 'Domestic', 'join_eui' => '70b3d57ed0000000', 'device_class' => 'A', 'cs_application_id' => '11111111-1111-4111-8111-111111111111', 'cs_device_profile_id' => '22222222-2222-4222-8222-222222222222', 'cs_device_profile' => 'SH ultrasonic', 'latitude' => -24.6, 'longitude' => 25.9, 'created_by' => null, 'suburb' => 'Block 8', 'installed_on' => '2026-12-01']);

        return User::create(['name' => 'Mpho Sebego', 'email' => 'mpho@example.test', 'password' => 'landlord-pass-1', 'status' => 'active',
            'role_id' => Role::where('is_customer', true)->value('id'), 'customer_account_id' => $a->id]);
    }

    public function test_myaccount_signs_in_customers_only(): void
    {
        $this->landlord();
        $this->get('/login')->assertDontSee('My Water Account');
        $this->get('http://myaccount.example.test/login')->assertOk()->assertSee('My Water Account');
        $this->post('http://myaccount.example.test/login', ['email' => 'admin@example.test', 'password' => 'correct-horse-battery'])->assertSessionHasErrors('email');
        $this->assertGuest();
        $this->post('http://myaccount.example.test/login', ['email' => 'mpho@example.test', 'password' => 'landlord-pass-1'])->assertRedirect('http://myaccount.example.test');
        $this->assertAuthenticated();
    }

    public function test_kyc_is_changed_by_request_and_staff_review_only(): void
    {
        $u = $this->landlord();
        $p = $this->actingAs($u)->getJson('/api/portal')->assertOk()->json();
        $this->assertSame('••••••789', $p['account']['kyc']['idNumber']);
        $this->assertTrue($p['account']['isLandlord']);
        // contact details are the customer's to change; KYC is not
        $this->actingAs($u)->putJson('/api/portal/contact', ['phone' => '72 000 002', 'email' => 'mpho.new@example.test', 'name' => 'Someone Else'])->assertOk();
        $a = $u->customerAccount->fresh();
        $this->assertSame(['+26772000002', 'Mpho Sebego'], [$a->phone, $a->name]);

        $this->actingAs($u)->post('/api/portal/kyc', ['physical_address' => 'Plot 9, Phakalane', 'message' => 'Moved',
            'documents' => [['kind' => 'proof_of_address', 'file' => UploadedFile::fake()->create('bill.pdf', 120, 'application/pdf')]]], ['Accept' => 'application/json'])->assertCreated();
        $this->actingAs($u)->postJson('/api/portal/kyc', ['postal_address' => 'P O Box 1'])->assertStatus(409);
        $this->assertNull($a->fresh()->physical_address); // not applied until reviewed

        $req = KycRequest::first();
        $this->actingAs($u)->get('/api/portal/kyc/documents/'.$req->documents->first()->id)->assertOk()->assertHeader('Content-Disposition');
        $this->actingAs($this->admin())->getJson('/api/admin/kyc')->assertOk()->assertJsonPath('0.changes.0.to', 'Plot 9, Phakalane');
        $this->actingAs($this->admin())->postJson('/api/admin/kyc/'.$req->id, ['decision' => 'reject'])->assertStatus(422);
        $this->actingAs($this->admin())->postJson('/api/admin/kyc/'.$req->id, ['decision' => 'approve'])->assertOk();
        $this->assertSame(['Plot 9, Phakalane', 'verified'], [$a->fresh()->physical_address, $a->fresh()->kyc_status]);
        $this->assertTrue(PortalAlert::where('kind', 'kyc')->exists());
        // staff may preview the portal, read-only
        $this->actingAs($this->admin())->getJson('/api/portal?account='.$a->id)->assertOk();
        $this->actingAs($this->admin())->putJson('/api/portal/contact?account='.$a->id, ['phone' => '71000003'])->assertForbidden();
    }

    public function test_buying_water_validates_the_meter_and_issues_a_token(): void
    {
        $u = $this->landlord();
        // integrations off: the meter validates, buying is refused
        $this->actingAs($u)->postJson('/api/portal/meters/validate', ['meter' => '04100012345'])->assertOk()
            ->assertJsonPath('meterNo', 'WM-900123')->assertJsonPath('own', true)->assertJson(['notice' => 'Buying water online opens once the vending system is connected.']);
        $this->actingAs($u)->postJson('/api/portal/purchases', ['meter' => '04100012345', 'amount' => 50, 'method' => 'card'])->assertStatus(409);

        Integrations::put('vending', ['mode' => 'test', 'tariff' => 10]);
        Integrations::put('payment', ['mode' => 'test']);
        Integrations::put('sms', ['mode' => 'test']);
        $this->actingAs($u)->postJson('/api/portal/meters/validate', ['meter' => '99999999999'])->assertStatus(422);
        $this->actingAs($u)->postJson('/api/portal/purchases', ['meter' => '04100012345', 'amount' => 5, 'method' => 'card'])->assertStatus(422)->assertJsonValidationErrors('amount');
        $this->actingAs($u)->postJson('/api/portal/purchases', ['meter' => '04100012345', 'amount' => 50, 'method' => 'orange'])->assertStatus(422)->assertJsonValidationErrors('phone');
        $r = $this->actingAs($u)->postJson('/api/portal/purchases', ['meter' => 'WM-900123', 'amount' => 50, 'method' => 'card'])->assertCreated()->json('purchase');
        $this->assertSame(['issued', 5000, true], [$r['status'], $r['litres'], $r['test']]);
        $this->assertMatchesRegularExpression('/^\d{4}( \d{4}){4}$/', $r['token']);
        $sms = SmsMessage::where('purpose', 'token')->first();
        $this->assertSame(['+26771000001', 'test'], [$sms->to, $sms->status]);
        $this->assertStringContainsString(str_replace(' ', '', $r['token']), str_replace(' ', '', $sms->body));
        // the linked-only meter uses the STS number on its account link
        $this->actingAs($u)->postJson('/api/portal/purchases', ['meter' => '04100099887', 'amount' => 20, 'method' => 'myzaka', 'phone' => '71000001'])->assertCreated();
        $this->assertSame(2, Purchase::where('status', 'issued')->count());
        $csv = $this->actingAs($u)->get('/api/portal/statement')->assertOk()->getContent();
        $this->assertStringContainsString('WM-900123', $csv);
    }

    public function test_landlord_lets_a_property_and_the_lease_ends(): void
    {
        $u = $this->landlord();
        Integrations::put('sms', ['mode' => 'test']);
        Integrations::put('vending', ['mode' => 'test']);
        Integrations::put('payment', ['mode' => 'test']);
        $this->actingAs($u)->postJson('/api/portal/tenancies', ['dev_eui' => '0000000000000001', 'name' => 'X', 'phone' => '71234567', 'starts_on' => '2026-12-01'])
            ->assertStatus(422)->assertJsonValidationErrors('dev_eui');
        $this->actingAs($u)->postJson('/api/portal/tenancies', ['dev_eui' => self::HOUSE, 'name' => 'Kagiso Molefe', 'phone' => '71 234 567',
            'email' => 'kagiso@example.test', 'starts_on' => '2026-12-01', 'ends_on' => '2027-11-30'])->assertCreated()->assertJsonPath('tenancies.0.tenant', 'Kagiso Molefe');
        $this->actingAs($u)->postJson('/api/portal/tenancies', ['dev_eui' => self::HOUSE, 'name' => 'Other', 'phone' => '71234568', 'starts_on' => '2026-12-01'])->assertStatus(422);

        $tenant = User::where('email', 'kagiso@example.test')->first();
        $this->assertTrue($tenant->isCustomer());
        $this->assertSame('LL-1-T1', $tenant->customerAccount->account_no);
        $this->assertFalse(CustomerMeter::where('customer_account_id', $u->customer_account_id)->where('dev_eui', self::HOUSE)->value('can_vend'));
        // landlord can no longer buy for the let property; the tenant can
        $this->actingAs($u)->postJson('/api/portal/meters/validate', ['meter' => '04100012345'])->assertStatus(422)->assertJsonValidationErrors('meter');
        $this->actingAs($tenant)->postJson('/api/portal/purchases', ['meter' => '04100012345', 'amount' => 30, 'method' => 'card'])->assertCreated();
        $this->actingAs($tenant)->getJson('/api/portal')->assertJsonPath('meters.0.lease.landlord', 'Mpho Sebego');

        // the SMS invitation sets a password, and stays valid for days (not 60 minutes)
        $sms = SmsMessage::where('purpose', 'tenancy')->latest('id')->first();
        $this->assertSame('+26771234567', $sms->to);
        preg_match('~/reset-password/([^?\s]+)\?email=([^\s.]+(?:\.[^\s.]+)*)~', $sms->body, $m);
        $this->assertNotEmpty($m);
        $this->travel(3)->days();
        $this->app['auth']->forgetGuards();
        $this->post('/reset-password', ['token' => $m[1], 'email' => 'kagiso@example.test', 'password' => 'tenant-new-pass-1', 'password_confirmation' => 'tenant-new-pass-1'])->assertRedirect('/login');
        $this->assertTrue(Hash::check('tenant-new-pass-1', $tenant->fresh()->password));
        $this->travelBack();

        // landlord ends the lease: the tenant loses the meter, keeps their history
        $t = Tenancy::first();
        $this->actingAs($u)->postJson('/api/portal/tenancies/'.$t->id.'/end', ['reason' => 'Moved out'])->assertOk()->assertJsonPath('tenancies.0.active', false);
        $this->assertFalse(CustomerMeter::where('customer_account_id', $tenant->customer_account_id)->exists());
        $this->assertTrue(CustomerMeter::where('customer_account_id', $u->customer_account_id)->where('dev_eui', self::HOUSE)->value('can_vend'));
        $this->actingAs($tenant)->getJson('/api/portal')->assertJsonCount(1, 'purchases')->assertJsonCount(0, 'meters');
        $this->actingAs($tenant)->getJson('/api/devices/'.self::HOUSE)->assertForbidden();

        // a lease whose end date passed ends by itself
        $this->actingAs($u)->postJson('/api/portal/tenancies', ['dev_eui' => self::FLAT, 'name' => 'Short Stay', 'phone' => '71234569', 'starts_on' => '2026-01-01', 'ends_on' => '2026-06-30'])->assertCreated();
        $this->assertSame(['ended' => 1, 'reminded' => 0], Tenancies::daily());
        $this->assertNotNull(Tenancy::where('dev_eui', self::FLAT)->value('ended_at'));
    }

    public function test_low_balance_alert_is_sent_once_a_day(): void
    {
        $u = $this->landlord();
        Integrations::put('sms', ['mode' => 'test']);
        $now = now()->toIso8601String();
        Http::fake(['live.example/api/devices/*' => Http::response(['device' => ['name' => 'm', 'lastSeenAt' => $now], 'lastKnown' => [
            'totalPurchase' => ['v' => 10.0, 'time' => $now], 'totalConsumption' => ['v' => 9.5, 'time' => $now], 'totalFlow' => ['v' => 19.9, 'time' => $now]],
            'storedDataReport' => ['object' => ['leakageStatus' => 0]]])]);
        $this->actingAs($u)->getJson('/api/portal/meters/'.self::HOUSE.'/summary')->assertOk()->assertJsonPath('creditL', 500);
        $this->actingAs($u)->getJson('/api/portal/meters/1111111111111111/summary')->assertForbidden();
        $r = BalanceAlerts::run();
        $this->assertSame([$r['checked'], 0], [$r['low'], $r['leak']]);
        $this->assertSame(0, BalanceAlerts::run()['low']);
        $mine = fn () => SmsMessage::where('purpose', 'low_balance')->where('customer_account_id', $u->customer_account_id)->count();
        $this->assertSame(2, $mine());
        // a customer who turns SMS off still sees the alert in the portal
        $this->actingAs($u)->putJson('/api/portal/alerts', ['sms' => false, 'email' => false, 'low_balance_l' => 3000])->assertOk();
        $this->travel(2)->days();
        BalanceAlerts::run();
        $this->assertSame(2, $mine());
        $this->assertSame(4, PortalAlert::where('kind', 'low_balance')->where('customer_account_id', $u->customer_account_id)->count());
    }

    public function test_support_tickets_wait_for_the_crm(): void
    {
        $u = $this->landlord();
        $t = $this->actingAs($u)->postJson('/api/portal/tickets', ['category' => 'leak', 'dev_eui' => self::HOUSE, 'subject' => 'Water running', 'body' => 'At night'])
            ->assertCreated()->json('ticket');
        $this->assertSame('queued', $t['crm']);
        $this->assertMatchesRegularExpression('/^LS-\d{4}-\d{5}$/', $t['reference']);
        $this->actingAs($u)->postJson('/api/portal/tickets', ['category' => 'leak', 'dev_eui' => '1111111111111111', 'subject' => 'x', 'body' => 'y'])->assertStatus(422);
        $this->actingAs($this->admin())->putJson('/api/admin/integrations/crm', ['mode' => 'test'])->assertOk()->assertJsonPath('ticketsSent', 1);
        $this->assertSame('sent', SupportTicket::first()->crm_state);
        $this->actingAs($u)->putJson('/api/admin/integrations/crm', ['mode' => 'off'])->assertForbidden();
    }
}
