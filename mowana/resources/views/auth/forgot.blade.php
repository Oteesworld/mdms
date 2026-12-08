@extends('auth.layout')
@section('title', 'Forgot password')
@section('sub', 'Reset your password')
@section('action', route('password.email'))
@section('body')
  <p class="lead">Enter the email you sign in with. We will email you a link to choose a new password.</p>
  <label for="email">Email</label>
  <input id="email" type="email" name="email" value="{{ old('email') }}" required autofocus autocomplete="username">
  <button type="submit">Email me a reset link</button>
  <div class="foot"><a href="{{ route('login') }}">Back to sign in</a></div>
@endsection
