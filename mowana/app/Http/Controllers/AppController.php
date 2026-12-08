<?php

namespace App\Http\Controllers;

use App\Support\Bootstrap;
use Illuminate\Http\Request;

/** Serves the Leeroy MDMS front end (copied from the live app) with the signed-in user's data injected. */
class AppController extends Controller
{
    private const PAGES = [
        'Amplified IoT.dc.html' => null,
        'Meter Platform.dc.html' => 'screen.meters',
        'Data Entry Forms.dc.html' => 'screen.settings',
        'Database Schema.dc.html' => 'screen.settings',
    ];

    public function show(Request $request, ?string $page = null)
    {
        $page = $page ? rawurldecode($page) : 'Amplified IoT.dc.html';
        abort_unless(array_key_exists($page, self::PAGES), 404);
        $user = $request->user();
        if ($user->isCustomer() && $page !== 'Amplified IoT.dc.html') {
            return redirect('/');
        }
        if (self::PAGES[$page] && $user->level(self::PAGES[$page]) < 1) {
            abort(403);
        }
        $html = file_get_contents(resource_path('frontend/'.$page));
        $boot = Bootstrap::for($user);
        $boot['csrf'] = csrf_token();
        $json = json_encode($boot, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_SLASHES);
        $inject = '<script>window.__MOWANA__ = '.$json.';</script><script src="/mowana.js?v='.@filemtime(public_path('mowana.js')).'"></script>'
            .'<script src="/portal.js?v='.@filemtime(public_path('portal.js')).'"></script>';
        $html = preg_replace('~<script src="\./support\.js"></script>~', $inject.'<script src="/support.js"></script>', $html, 1);

        return response($html)->header('Content-Type', 'text/html; charset=utf-8')->header('Cache-Control', 'no-store');
    }

    public function bootstrap(Request $request)
    {
        return response()->json(Bootstrap::for($request->user()) + ['csrf' => csrf_token()]);
    }
}
