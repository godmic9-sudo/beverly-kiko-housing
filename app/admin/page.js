'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { signIn, signOut, useSession } from 'next-auth/react';
import AmbientPlayer from '../ambient-player';
import AdminDashboard from '../admin-dashboard';

export default function AdminPage() {
  const { status: sessionStatus } = useSession();
  const landlordLoggedIn = sessionStatus === 'authenticated';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [units, setUnits] = useState([]);
  const [payments, setPayments] = useState([]);
  const [adminDataError, setAdminDataError] = useState('');

  const loadAdminData = useCallback(async () => {
    const [unitsRes, paymentsRes] = await Promise.all([
      fetch('/api/admin/units'),
      fetch('/api/admin/payments'),
    ]);
    const unitsData = await unitsRes.json().catch(() => ({}));
    const paymentsData = await paymentsRes.json().catch(() => ({}));
    if (!unitsRes.ok || !paymentsRes.ok) {
      throw new Error(unitsData.message || paymentsData.message || 'Could not load landlord data.');
    }
    setUnits(unitsData.units || []);
    setPayments(paymentsData.payments || []);
    setAdminDataError('');
  }, []);

  useEffect(() => {
    if (!landlordLoggedIn) return undefined;
    const refresh = () => loadAdminData().catch((error) => {
      setAdminDataError(error.message || 'Could not load landlord data.');
    });
    refresh();
    const timer = setInterval(refresh, 20000);
    return () => clearInterval(timer);
  }, [landlordLoggedIn, loadAdminData]);

  const handleLogin = async (event) => {
    event.preventDefault();
    setLoginError('');
    setLoginLoading(true);
    try {
      const preflight = await fetch('/api/auth/csrf');
      if (!preflight.ok) throw new Error('not-configured');
      const result = await signIn('credentials', { username, password, redirect: false });
      if (result?.code === 'server_error') {
        setLoginError('The server could not reach its database. Check DATABASE_URL in your hosting settings (open /api/health for details).');
      } else if (!result || result.error) {
        let databaseUnavailable = false;
        try {
          const healthResponse = await fetch('/api/health');
          const health = await healthResponse.json();
          databaseUnavailable = health?.database?.ok === false;
        } catch {}
        setLoginError(databaseUnavailable
          ? 'The server could not reach its database. Check DATABASE_URL in your hosting settings (open /api/health for details).'
          : 'Invalid username or password, or too many attempts. Please try again in a few minutes.');
      } else {
        setPassword('');
        setShowPassword(false);
      }
    } catch {
      setLoginError('The login service is not set up correctly on the server. Check AUTH_SECRET and DATABASE_URL in your hosting settings (open /api/health for details).');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    await signOut({ redirect: false });
    setUnits([]);
    setPayments([]);
  };

  if (landlordLoggedIn) {
    return (
      <>
        <AdminDashboard
          units={units}
          payments={payments}
          dataError={adminDataError}
          onLogout={handleLogout}
          onRefresh={loadAdminData}
        />
        <AmbientPlayer />
      </>
    );
  }

  return (
    <div className="admin-login-page">
      <header className="admin-login-header">
        <strong>Beverly Kiko Housing</strong>
        <Link href="/">Back to payment page</Link>
      </header>
      <main className="admin-login-main">
        {sessionStatus === 'loading' ? (
          <div className="admin-login-card" role="status">Checking your session…</div>
        ) : (
          <section className="admin-login-card">
            <h1>Landlord portal</h1>
            <p>Sign in to manage payments, units, and tenants.</p>
            {loginError && <div className="admin-error" role="alert">{loginError}</div>}
            <form onSubmit={handleLogin}>
              <label>
                Username
                <input
                  type="text"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="username"
                  required
                />
              </label>
              <div className="admin-password-group">
                <label htmlFor="admin-password">Password</label>
                <div className="admin-password-field">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    required
                  />
                  <button
                    className="admin-password-toggle"
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((visible) => !visible)}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>
              <button className="admin-primary-button" type="submit" disabled={loginLoading}>
                {loginLoading ? 'Signing in…' : 'Sign in'}
              </button>
            </form>
          </section>
        )}
      </main>
      <AmbientPlayer />
    </div>
  );
}
