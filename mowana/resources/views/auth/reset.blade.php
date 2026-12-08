@extends('auth.layout')
@section('title', 'Choose a new password')
@section('sub', 'Choose a new password')
@section('action', route('password.update'))
@section('body')
  <input type="hidden" name="token" value="{{ $token }}">
  <label for="email">Email</label>
  <input id="email" type="email" name="email" value="{{ old('email', $email) }}" required autocomplete="username">
  <label for="password">New password</label>
  <input id="password" type="password" name="password" required minlength="10" autofocus autocomplete="new-password">
  <label for="password_confirmation">Repeat the new password</label>
  <input id="password_confirmation" type="password" name="password_confirmation" required minlength="10" autocomplete="new-password">
  <p class="lead" style="font-size:11.5px;margin-top:-6px">At least 10 characters.</p>
  <button type="submit">Save new password</button>
  <div class="foot"><a href="{{ route('login') }}">Back to sign in</a></div>
@endsection
