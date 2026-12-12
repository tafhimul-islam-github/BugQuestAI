<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\PersonalAccessToken;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as SocialiteUser;
use Mockery;
use Tests\TestCase;

class SocialAuthTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'services.frontend_url' => 'http://localhost:5173',
            'services.google.client_id' => 'google-client',
            'services.google.client_secret' => 'google-secret',
            'services.google.redirect' => 'http://localhost:8000/api/auth/google/callback',
            'services.github.client_id' => 'github-client',
            'services.github.client_secret' => 'github-secret',
            'services.github.redirect' => 'http://localhost:8000/api/auth/github/callback',
        ]);
    }

    public function test_google_redirect_starts_the_socialite_flow(): void
    {
        $provider = Mockery::mock();
        $provider->shouldReceive('scopes')->once()->with(['openid', 'email', 'profile'])->andReturnSelf();
        $provider->shouldReceive('redirect')->once()->andReturn(redirect('https://accounts.google.test/oauth'));
        Socialite::shouldReceive('driver')->once()->with('google')->andReturn($provider);

        $this->get('/api/auth/google/redirect')
            ->assertRedirect('https://accounts.google.test/oauth');
    }

    public function test_real_provider_redirects_are_registered_and_store_oauth_state_in_session(): void
    {
        $this->get('/api/auth/google/redirect')
            ->assertRedirectContains('accounts.google.com');

        $this->assertNotEmpty($this->app['session.store']->get('state'));

        $this->get('/api/auth/github/redirect')
            ->assertRedirectContains('github.com/login/oauth/authorize');

        $this->assertNotEmpty($this->app['session.store']->get('state'));
    }

    public function test_google_callback_creates_a_learner_and_returns_a_sanctum_token(): void
    {
        $this->mockSocialiteUser('google', [
            'id' => 'google-user-42',
            'name' => 'OAuth Learner',
            'email' => 'Learner@example.com',
            'verified_email' => true,
        ]);

        $response = $this->get('/api/auth/google/callback');

        $response->assertRedirectContains('http://localhost:5173/login#oauth_token=');
        $user = User::where('email', 'learner@example.com')->firstOrFail();
        $this->assertSame('learner', $user->role);
        $this->assertSame('active', $user->status);
        $this->assertDatabaseHas('social_accounts', [
            'user_id' => $user->id,
            'provider' => 'google',
            'provider_user_id' => 'google-user-42',
        ]);
        $this->assertSame(1, PersonalAccessToken::where('tokenable_id', $user->id)->count());
    }

    public function test_github_callback_creates_an_account_from_its_verified_email(): void
    {
        $this->mockSocialiteUser('github', [
            'id' => 'github-user-12',
            'name' => 'GitHub Learner',
            'email' => 'github@example.com',
        ]);

        $response = $this->get('/api/auth/github/callback');

        $response->assertRedirectContains('http://localhost:5173/login#oauth_token=');
        $this->assertDatabaseHas('social_accounts', [
            'provider' => 'github',
            'provider_user_id' => 'github-user-12',
        ]);
        $this->assertDatabaseHas('users', [
            'email' => 'github@example.com',
            'role' => 'learner',
        ]);
    }

    public function test_verified_social_email_links_to_an_existing_account_without_changing_its_role(): void
    {
        $existingUser = User::create([
            'name' => 'Existing Educator',
            'email' => 'existing@example.com',
            'password' => Hash::make('password123'),
            'role' => 'educator',
            'status' => 'active',
        ]);

        $this->mockSocialiteUser('google', [
            'id' => 'google-existing-user',
            'name' => 'Existing Educator',
            'email' => 'EXISTING@example.com',
            'verified_email' => true,
        ]);

        $this->get('/api/auth/google/callback')
            ->assertRedirectContains('http://localhost:5173/login#oauth_token=');

        $this->assertDatabaseHas('social_accounts', [
            'user_id' => $existingUser->id,
            'provider' => 'google',
            'provider_user_id' => 'google-existing-user',
        ]);
        $this->assertSame(1, User::whereRaw('LOWER(email) = ?', ['existing@example.com'])->count());
        $this->assertSame('educator', $existingUser->fresh()->role);
    }

    public function test_google_callback_rejects_an_unverified_email(): void
    {
        $this->mockSocialiteUser('google', [
            'id' => 'google-unverified-user',
            'name' => 'Unverified User',
            'email' => 'unverified@example.com',
            'verified_email' => false,
        ]);

        $this->get('/api/auth/google/callback')
            ->assertRedirectContains('oauth_error=email_not_verified');

        $this->assertDatabaseMissing('users', ['email' => 'unverified@example.com']);
        $this->assertDatabaseMissing('social_accounts', ['provider_user_id' => 'google-unverified-user']);
    }

    private function mockSocialiteUser(string $providerName, array $attributes): void
    {
        $provider = Mockery::mock();
        $provider->shouldReceive('user')->once()->andReturn(SocialiteUser::fake($attributes));
        Socialite::shouldReceive('driver')->once()->with($providerName)->andReturn($provider);
    }
}
