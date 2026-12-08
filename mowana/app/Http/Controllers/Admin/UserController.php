<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Role;
use App\Models\User;
use App\Support\Access;
use App\Support\Bootstrap;
use App\Support\MailSettings;
use Illuminate\Support\Facades\Password;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class UserController extends Controller
{
    public function index()
    {
        return response()->json(User::with('role')->orderBy('name')->get()->map(fn ($u) => Bootstrap::user($u)));
    }

    public function store(Request $request)
    {
        $data = $this->validated($request, null);
        $user = User::create($data);
        Access::forget();

        return response()->json(Bootstrap::user($user->load('role')), 201);
    }

    public function update(Request $request, User $user)
    {
        $data = $this->validated($request, $user);
        if ($user->is($request->user()) && (($data['role_id'] ?? $user->role_id) != $user->role_id || ($data['status'] ?? $user->status) !== $user->status)) {
            throw ValidationException::withMessages(['role_id' => 'You cannot change your own role or status.']);
        }
        if (empty($data['password'])) {
            unset($data['password']);
        }
        $user->fill($data);
        $this->keepAnAdmin($user);
        $user->save();
        Access::forget();

        return response()->json(Bootstrap::user($user->load('role')));
    }

    public function destroy(Request $request, User $user)
    {
        if ($user->is($request->user())) {
            return response()->json(['error' => 'You cannot delete your own account.'], 422);
        }
        $user->status = 'deleted';
        $this->keepAnAdmin($user);
        $user->delete();

        return response()->json(['deleted' => true]);
    }

    /** POST /api/admin/users/{user}/reset-link: a one-hour reset link to hand to the user (also emailed when email is set up). */
    public function resetLink(User $user)
    {
        $token = Password::broker()->createToken($user);
        $url = url(route('password.reset', ['token' => $token, 'email' => $user->email], false));
        $emailed = false;
        if (MailSettings::configured()) {
            MailSettings::apply();
            try {
                $user->sendPasswordResetNotification($token);
                $emailed = true;
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return response()->json(['url' => $url, 'emailed' => $emailed, 'expiresMinutes' => (int) config('auth.passwords.users.expire', 60)]);
    }

    private function validated(Request $request, ?User $user): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190', Rule::unique('users', 'email')->ignore($user?->id)],
            'title' => ['nullable', 'string', 'max:120'],
            'scope' => ['nullable', 'string', 'max:120'],
            'role_id' => ['required', 'exists:roles,id'],
            'status' => ['required', Rule::in(['active', 'suspended'])],
            'customer_account_id' => ['nullable', 'exists:customer_accounts,id'],
            'password' => [$user ? 'nullable' : 'required', 'string', 'min:10', 'max:200'],
        ]);
        $role = Role::find($data['role_id']);
        if ($role->is_customer && empty($data['customer_account_id'])) {
            throw ValidationException::withMessages(['customer_account_id' => 'Choose the customer account this login belongs to.']);
        }
        if (! $role->is_customer) {
            $data['customer_account_id'] = null;
        }
        $data['email'] = strtolower($data['email']);

        return $data;
    }

    /** Refuse any change that would leave nobody able to manage users. */
    private function keepAnAdmin(User $changing): void
    {
        $adminRole = Role::where('slug', 'admin')->value('id');
        $others = User::where('role_id', $adminRole)->where('status', 'active')->where('id', '!=', $changing->id)->count();
        $stillAdmin = $changing->role_id == $adminRole && $changing->status === 'active';
        if (! $stillAdmin && $others === 0) {
            throw ValidationException::withMessages(['role_id' => 'At least one active Admin must remain.']);
        }
    }
}
