<?php

namespace App\Http\Controllers;

use App\Models\SocialAccount;
use App\Models\User;
use GuzzleHttp\Exception\GuzzleException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\InvalidStateException;
use Laravel\Socialite\Two\User as SocialiteUser;
use Symfony\Component\HttpFoundation\RedirectResponse;

class SocialAuthController extends Controller
{
    public function redirect(string $provider): RedirectResponse
    {
        if (! $this->isConfigured($provider)) {
            return $this->frontendRedirect(error: 'provider_not_configured');
        }

        $socialite = Socialite::driver($provider);

        if ($provider === 'google') {
            $socialite->scopes(['openid', 'email', 'profile']);
        } else {
            $socialite->scopes(['read:user', 'user:email']);
        }

        return $socialite->redirect();
    }

    public function callback(Request $request, string $provider): RedirectResponse
    {
        if ($request->filled('error')) {
            return $this->frontendRedirect(error: 'cancelled');
        }

        if (! $this->isConfigured($provider)) {
            return $this->frontendRedirect(error: 'provider_not_configured');
        }

        try {
            /** @var SocialiteUser $socialUser */
            $socialUser = Socialite::driver($provider)->user();
        } catch (InvalidStateException|GuzzleException $exception) {
            report($exception);

            return $this->frontendRedirect(error: 'oauth_failed');
        }

        $providerId = trim((string) $socialUser->getId());
        if ($providerId === '') {
            return $this->frontendRedirect(error: 'oauth_failed');
        }

        $linkedAccount = SocialAccount::with('user')
            ->where('provider', $provider)
            ->where('provider_user_id', $providerId)
            ->first();

        if ($linkedAccount) {
            $user = $linkedAccount->user;
        } else {
            $email = $this->verifiedEmail($provider, $socialUser);

            if (! $email) {
                return $this->frontendRedirect(error: 'email_not_verified');
            }

            $user = DB::transaction(function () use ($provider, $providerId, $email, $socialUser): User {
                $linkedAccount = SocialAccount::with('user')
                    ->where('provider', $provider)
                    ->where('provider_user_id', $providerId)
                    ->lockForUpdate()
                    ->first();

                if ($linkedAccount) {
                    return $linkedAccount->user;
                }

                $user = User::query()
                    ->whereRaw('LOWER(email) = ?', [$email])
                    ->lockForUpdate()
                    ->first();

                if (! $user) {
                    $name = trim((string) ($socialUser->getName() ?: $socialUser->getNickname()));
                    if ($name === '') {
                        $name = strstr($email, '@', true) ?: 'BugQuest learner';
                    }

                    $user = User::create([
                        'name' => $name,
                        'email' => $email,
                        'password' => Str::random(64),
                        'role' => 'learner',
                        'status' => 'active',
                        'target_role' => 'Full-Stack Developer',
                        'settings' => [
                            'theme' => 'dark',
                            'default_language' => 'javascript',
                        ],
                    ]);
                }

                SocialAccount::create([
                    'user_id' => $user->id,
                    'provider' => $provider,
                    'provider_user_id' => $providerId,
                ]);

                return $user;
            });
        }

        if ($user->isSuspended()) {
            return $this->frontendRedirect(error: 'account_suspended');
        }

        $user->forceFill(['last_login_at' => now()])->save();
        $token = $user->createToken("oauth_{$provider}")->plainTextToken;

        return $this->frontendRedirect(token: $token);
    }

    private function isConfigured(string $provider): bool
    {
        $config = config("services.{$provider}");

        return is_array($config)
            && filled($config['client_id'] ?? null)
            && filled($config['client_secret'] ?? null)
            && filled($config['redirect'] ?? null);
    }

    private function verifiedEmail(string $provider, SocialiteUser $socialUser): ?string
    {
        $email = trim((string) $socialUser->getEmail());

        if ($email === '' || ! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return null;
        }

        if ($provider === 'google' && ($socialUser->user['verified_email'] ?? false) !== true) {
            return null;
        }

        return Str::lower($email);
    }

    private function frontendRedirect(?string $token = null, ?string $error = null): RedirectResponse
    {
        $url = rtrim((string) config('services.frontend_url'), '/').'/login';

        if ($token !== null) {
            return redirect()->away($url.'#oauth_token='.rawurlencode($token));
        }

        return redirect()->away($url.'?oauth_error='.rawurlencode($error ?? 'oauth_failed'));
    }
}
