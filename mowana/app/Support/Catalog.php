<?php

namespace App\Support;

/**
 * The screens, capabilities, roles and modules of the Leeroy MDMS front end, taken from the live app
 * (NAV, ROLES and MODULES in "Amplified IoT.dc.html") so Mowana starts with the same information.
 */
final class Catalog
{
    /** Screen key => label, in navigation order. */
    public const SCREENS = [
        'dash' => 'Dashboard', 'map' => 'Network map', 'reports' => 'Reports', 'mdm' => 'Data pipeline',
        'network' => 'LoRaWAN', 'gateways' => 'Gateways', 'sites' => 'Sites',
        'domestic' => 'Domestic clients', 'business' => 'Business clients', 'gov' => 'Government',
        'meters' => 'Meters', 'bulk' => 'Bulk meters', 'portal' => 'Customer portal', 'settings' => 'Settings',
    ];

    /** Capability key => label (the live "Roles & permissions" matrix, plus portal accounts). */
    public const CAPABILITIES = [
        'dashboards.view' => 'View dashboards',
        'reports.export' => 'Export reports',
        'vend.issue' => 'Issue tokens / vend',
        'vend.reverse' => 'Reverse a transaction',
        'kyc.edit' => 'Edit client KYC',
        'meter.commission' => 'Commission a meter',
        'downlink.send' => 'Send downlink command',
        'gateways.manage' => 'Manage gateways',
        'users.manage' => 'Manage users & roles',
        'customers.manage' => 'Manage customer portal accounts',
    ];

    /**
     * Roles: slug => [name, description, capability levels in CAPABILITIES order (0 none, 1 limited, 2 full), screens].
     * The first five columns are the live matrix (Admin, Ops, Finance, Vendor, Field).
     */
    public static function roles(): array
    {
        $all = array_keys(self::SCREENS);
        $staff = array_values(array_diff($all, ['settings']));

        return [
            'admin' => ['Admin', 'Full access, including users, roles and modules.', [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], $all],
            'ops' => ['Ops', 'Control room: network, meters and clients.', [2, 2, 1, 0, 2, 2, 2, 1, 0, 1], $staff],
            'finance' => ['Finance', 'Sales, vending and revenue reporting.', [2, 2, 2, 2, 1, 0, 0, 0, 0, 1], ['dash', 'reports', 'mdm', 'domestic', 'business', 'gov', 'meters', 'portal']],
            'vendor' => ['Vendor', 'Token sales at counters and agents.', [1, 0, 2, 0, 0, 0, 0, 0, 0, 0], ['dash', 'domestic', 'business', 'meters']],
            'field' => ['Field', 'Technicians: commissioning and site work.', [1, 0, 0, 0, 0, 2, 1, 0, 0, 0], ['dash', 'mdm', 'map', 'network', 'gateways', 'sites', 'meters', 'bulk']],
            'viewer' => ['Viewer', 'Read-only managers: dashboards and reports.', [1, 1, 0, 0, 0, 0, 0, 0, 0, 0], ['dash', 'map', 'reports', 'mdm', 'sites', 'bulk']],
            'customer' => ['Customer', 'Customer portal only: own meters, usage and purchases.', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], ['portal']],
        ];
    }

    /** Modules: key => [name, description, meta, enabled, screens hidden when off, capabilities withdrawn when off]. */
    public const MODULES = [
        'vending' => ['Prepaid vending', 'Token generation, STS meters, counter and online channels.', '3 providers connected', true, [], ['vend.issue', 'vend.reverse']],
        'lns' => ['LoRaWAN network server', 'Uplink decoding, ADR, downlink queue, gateway registry.', 'ChirpStack · live', true, ['network', 'gateways'], ['downlink.send', 'gateways.manage']],
        'bypass' => ['Bypass detection', 'Nightly anomaly detector over midnight and live-data ports.', 'Last run 03:20', true, [], []],
        'bulk' => ['Bulk meter balancing', 'District metered areas: bulk vs sub-meter reconciliation.', '38 DMAs configured', true, ['bulk'], []],
        'portal' => ['Customer portal', 'Self-service usage, purchases and fault logging. Off blocks customer sign-in.', 'Customer accounts', true, ['portal'], ['customers.manage']],
        'leaks' => ['Leak advisories', 'Continuous-flow detection with SMS notification.', 'SMS gateway: Orange', true, [], []],
        'debt' => ['Debt management', 'Arrears ageing, payment plans, restriction workflow.', 'Not configured', false, [], []],
        'workorders' => ['Field work orders', 'Technician dispatch, inspection outcomes, photo capture.', 'Pilot · Block 8', true, [], []],
        'govbilling' => ['Government billing', 'Vote-based consolidated invoicing for ministries.', '11 ministries', false, [], []],
    ];

    /** Staff listed on the live Settings > Users tab: name, email, title, role slug, scope, status. */
    public const STAFF = [
        ['Leeroy Kgosi', 'l.kgosi@amplifiediot.co.bw', 'Network Administrator', 'admin', 'All zones', 'active'],
        ['Mpho Tau', 'm.tau@wuc.co.bw', 'Revenue Analyst', 'finance', 'Gaborone', 'active'],
        ['Kabelo Moloi', 'k.moloi@wuc.co.bw', 'Field Supervisor', 'field', 'Block 8, Block 9', 'active'],
        ['Naledi Seretse', 'n.seretse@wuc.co.bw', 'Vendor Agent', 'vendor', 'CBD counter', 'active'],
        ['Tebogo Phiri', 't.phiri@wuc.co.bw', 'Finance Controller', 'finance', 'All zones', 'active'],
        ['Amogelang Dube', 'a.dube@wuc.co.bw', 'Field Technician', 'field', 'Old Naledi', 'suspended'],
        ['Gorata Mmusi', 'g.mmusi@wuc.co.bw', 'Municipal Manager', 'viewer', 'Read-only, all', 'active'],
        ['noc.ops (service)', 'noc@amplifiediot.co.bw', 'API integration', 'ops', 'Network only', 'active'],
    ];

    /** Live meters in ChirpStack (LIVE_EUIS in the live app) and the live business client they belong to. */
    public const LIVE_EUIS = ['004a7701240c1fc9', '004a7701240c2033', '8695311001828500', '9cd9cb00000344b0'];
}
