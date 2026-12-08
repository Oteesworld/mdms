@extends('auth.layout')
@section('title', 'Sign in')
@section('action', route('login'))
@section('body')
  <label for="email">Email</label>
  <input id="email" type="email" name="email" value="{{ old('email') }}" required autofocus autocomplete="username">
  <label for="password">Password</label>
  <input id="password" type="password" name="password" required autocomplete="current-password">
  <label class="row" style="font-weight:400"><input type="checkbox" name="remember" value="1"> Keep me signed in</label>
  <button type="submit">Sign in</button>
  <div class="foot"><a href="{{ route('password.request') }}">Forgot your password?</a></div>
@endsection
