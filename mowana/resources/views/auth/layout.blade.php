<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>@yield('title') · {{ $portal ? 'My Water Account' : 'Leeroy MDMS' }}</title>
<link rel="icon" href="/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#F7F8FA;font-family:'Roboto',system-ui,sans-serif;color:#181D23}
.card{width:100%;max-width:380px;background:#fff;border:1px solid #E0E3E7;border-radius:10px;padding:28px 28px 22px;margin:16px}
.logo{height:64px;display:block;margin:0 auto 6px}.sub{text-align:center;font-size:12.5px;color:#767E89;margin-bottom:22px}
.test{display:block;text-align:center;font-size:11px;font-weight:600;color:#965A00;background:#FAF0DC;border-radius:5px;padding:5px 8px;margin-bottom:18px}
label{display:block;font-size:12px;font-weight:600;color:#3A424C;margin:0 0 5px}
input[type=email],input[type=password]{width:100%;height:38px;border:1px solid #D2D6DC;border-radius:6px;padding:0 11px;font:inherit;font-size:13px;margin-bottom:14px}
input:focus{outline:2px solid #00468C33;border-color:#00468C}
.row{display:flex;align-items:center;gap:7px;font-size:12px;color:#49515C;margin-bottom:18px}
button{width:100%;height:40px;border:0;border-radius:6px;background:#00468C;color:#fff;font:inherit;font-size:13px;font-weight:600;cursor:pointer}button:hover{background:#003A75}
.err{background:#FAE8E6;color:#8E1F18;border:1px solid #F0C4C0;border-radius:6px;padding:9px 11px;font-size:12px;margin-bottom:14px}
.ok{background:#E6F2EA;color:#1C6B3D;border:1px solid #BFDCC9;border-radius:6px;padding:9px 11px;font-size:12px;margin-bottom:14px;line-height:1.45}
.lead{font-size:12.5px;color:#49515C;line-height:1.5;margin:0 0 16px}
a{color:#00468C;font-weight:600;text-decoration:none}a:hover{text-decoration:underline}
.foot{text-align:center;font-size:11px;color:#8A919B;margin-top:16px}
</style>
</head>
<body>
<form class="card" method="POST" action="@yield('action')">
  @csrf
  <img class="logo" src="/assets/leeroy-logo.png" alt="Leeroy Systems">
  @if ($portal)
  <div class="sub" style="margin-bottom:6px;font-size:15px;font-weight:600;color:#181D23">My Water Account</div>
  <div class="sub">@yield('sub', 'Buy water, follow your usage and manage your account')</div>
  <span class="test">Pre-production test site · purchases and SMS run in test mode</span>
  @else
  <div class="sub">@yield('sub', 'Smart meter management · staff and customer sign-in')</div>
  <span class="test">Mowana test environment · live data, separate accounts</span>
  @endif
  @if (session('status'))<div class="ok">{{ session('status') }}</div>@endif
  @if ($errors->any())<div class="err">{{ $errors->first() }}</div>@endif
  @yield('body')
</form>
</body>
</html>
