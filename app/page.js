'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useSession, signIn, signOut } from 'next-auth/react';
import { MONTHS } from '../lib/months';
import AdminDashboard from './admin-dashboard';

export default function App() {
  const [activeTab, setActiveTab] = useState('tenant');
  
  // Landlord Auth state
  const { status: sessionStatus } = useSession();
  const landlordLoggedIn = sessionStatus === 'authenticated';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  // Units state
  const [units, setUnits] = useState([]);
  const [unitsLoading, setUnitsLoading] = useState(true);
  const [unitsError, setUnitsError] = useState('');

  // Tenant Payment state
  const [selectedUnitId, setSelectedUnitId] = useState('1');
  const [selectedMonths, setSelectedMonths] = useState(['October 2026']);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [tenantName, setTenantName] = useState('');
  const [tenantEmail, setTenantEmail] = useState('');
  const [paymentProvider, setPaymentProvider] = useState('MTN Mobile Money');
  const [paymentStep, setPaymentStep] = useState('form'); // form, processing, receipt
  const [receiptData, setReceiptData] = useState(null);
  const [paymentError, setPaymentError] = useState('');
  const [payments, setPayments] = useState([]);

  // Audio Player state
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef(null);

  const monthsList = MONTHS;

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  // Load units (public list: no tenant details) from the database
  useEffect(() => {
    fetch('/api/units')
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.units) throw new Error(d.message || 'Could not load units.');
        setUnits(d.units);
        setUnitsError('');
        setSelectedUnitId((prev) => (d.units.some((u) => u.id === prev) ? prev : d.units[0]?.id || ''));
      })
      .catch((err) => setUnitsError(err.message || 'Could not load units.'))
      .finally(() => setUnitsLoading(false));
  }, []);

  // Landlord data (only fetched while signed in; the server re-checks the session on every call)
  const loadAdminData = async () => {
    try {
      const [u, p] = await Promise.all([fetch('/api/admin/units'), fetch('/api/admin/payments')]);
      if (u.ok) setUnits((await u.json()).units);
      if (p.ok) setPayments((await p.json()).payments);
    } catch {}
  };
  useEffect(() => {
    if (!landlordLoggedIn || activeTab !== 'landlord') return;
    loadAdminData();
    const t = setInterval(loadAdminData, 20000);
    return () => clearInterval(t);
  }, [landlordLoggedIn, activeTab]);

  const currentUnit = units.find(u => u.id === selectedUnitId) || units[0] || { id: '', name: '', location: '', price: 0, tenant: 'N/A', occupied: false };
  const totalPrice = currentUnit.price * (selectedMonths.length || 1);

  const handleMonthToggle = (month) => {
    if (selectedMonths.includes(month)) {
      if (selectedMonths.length > 1) {
        setSelectedMonths(selectedMonths.filter(m => m !== month));
      }
    } else {
      setSelectedMonths([...selectedMonths, month]);
    }
  };

  const handlePaySubmit = async (e) => {
    e.preventDefault();
    if (!phoneNumber || !currentUnit.id) return;
    setPaymentError('');
    setPaymentStep('processing');

    try {
      // 1) Start the payment on the server. The server works out the amount from the unit's price.
      const startRes = await fetch('/api/pay-nylon-rent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          unitId: currentUnit.id,
          months: selectedMonths,
          name: tenantName,
          email: tenantEmail,
          phone: phoneNumber,
          network: paymentProvider,
        }),
      });
      const startData = await startRes.json();
      if (!startRes.ok || !startData.success) {
        throw new Error(startData.message || 'Could not start payment.');
      }

      // 2) Poll for the result (every 3s, up to ~2 minutes)
      let result = { status: 'pending' };
      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        const statusRes = await fetch(`/api/payment-status?reference=${encodeURIComponent(startData.reference)}`);
        const statusData = await statusRes.json();
        if (statusData.status === 'success' || statusData.status === 'failed') {
          result = statusData;
          break;
        }
      }

      if (result.status === 'success') {
        setReceiptData(result.receipt);
        setPaymentStep('receipt');
      } else if (result.status === 'failed') {
        throw new Error('The payment was declined or cancelled.');
      } else {
        throw new Error('We did not get a confirmation in time. If money left your account, contact the landlord with your phone number.');
      }
    } catch (err) {
      setPaymentError(err.message);
      setPaymentStep('form');
    }
  };

  const handleLandlordLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    try {
      // If the server isn't configured (e.g. AUTH_SECRET missing), say so instead of letting Auth.js take over the page
      const pre = await fetch('/api/auth/csrf');
      if (!pre.ok) throw new Error('not-configured');
      const res = await signIn('credentials', { username, password, redirect: false });
      if (res?.code === 'server_error') {
        setLoginError('The server could not reach its database. Check DATABASE_URL in your hosting settings (open /api/health for details).');
      } else if (!res || res.error) {
        // Distinguish "wrong password" from "database is down"
        let dbDown = false;
        try {
          const h = await (await fetch('/api/health')).json();
          dbDown = h?.database?.ok === false;
        } catch {}
        setLoginError(dbDown
          ? 'The server could not reach its database. Check DATABASE_URL in your hosting settings (open /api/health for details).'
          : 'Invalid username or password, or too many attempts. Please try again in a few minutes.');
      } else {
        setPassword('');
      }
    } catch {
      setLoginError('The login service is not set up correctly on the server. Check AUTH_SECRET and DATABASE_URL in your hosting settings (open /api/health for details).');
    }
  };

  const handleLandlordLogout = async () => {
    await signOut({ redirect: false });
    setUnits((prev) => prev.map(({ tenant, occupied, ...publicFields }) => publicFields));
    setPayments([]);
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f4f7f6', fontFamily: 'Inter, sans-serif', paddingBottom: activeTab === 'landlord' && landlordLoggedIn ? '0' : '90px' }}>
      
      {/* Hidden Audio Element for Gospel Stream */}
      <audio 
        ref={audioRef} 
        src="https://stream.zeno.fm/f3wvbbqmdg8uv" 
        preload="none"
      />

      {/* Top Header */}
      {!(activeTab === 'landlord' && landlordLoggedIn) && <header style={{ backgroundColor: '#133e38', color: 'white', padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 'bold' }}>Beverly Kiko Housing Uganda</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '12px', opacity: 0.8 }}>Mobile Money Rent Payment System</p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button 
            onClick={() => setActiveTab('tenant')}
            style={{ 
              background: activeTab === 'tenant' ? '#1b5e55' : 'rgba(255,255,255,0.1)', 
              color: 'white', border: '1px solid rgba(255,255,255,0.3)', padding: '8px 14px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' 
            }}
          >
            🏢 Tenant Portal
          </button>
          <button 
            onClick={() => setActiveTab('landlord')}
            style={{ 
              background: activeTab === 'landlord' ? '#1b5e55' : 'rgba(255,255,255,0.1)', 
              color: 'white', border: '1px solid rgba(255,255,255,0.3)', padding: '8px 14px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' 
            }}
          >
            🔒 Landlord Portal
          </button>
        </div>
      </header>}

      {/* Main Content Area */}
      <main style={activeTab === 'landlord' && landlordLoggedIn
        ? { maxWidth: 'none', margin: 0, padding: 0 }
        : { maxWidth: '600px', margin: '24px auto', padding: '0 16px' }}>
        
        {/* TENANT PORTAL TAB */}
        {activeTab === 'tenant' && (
          <div style={{ background: 'white', borderRadius: '12px', padding: '24px', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}>
            
            {paymentStep === 'form' && (
              <form onSubmit={handlePaySubmit}>
                <h2 style={{ fontSize: '22px', color: '#133e38', marginBottom: '8px' }}>Pay Rent Online</h2>
                <p style={{ fontSize: '14px', color: '#666', marginBottom: '20px' }}>Select your housing unit, tick your months, and pay via Mobile Money.</p>

                {unitsError && <div style={{ backgroundColor: '#f8d7da', color: '#842029', padding: '10px', borderRadius: '6px', fontSize: '13px', marginBottom: '16px' }}>Could not load housing units. Please try again later or contact the landlord.</div>}

                <div style={{ marginBottom: '20px' }}>
                  <label style={{ display: 'block', fontWeight: 'bold', fontSize: '14px', marginBottom: '8px', color: '#333' }}>Select Housing Unit</label>
                  <select 
                    value={selectedUnitId} 
                    onChange={(e) => setSelectedUnitId(e.target.value)}
                    style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #ccc', fontSize: '14px', backgroundColor: '#fff' }}
                  >
                    {unitsLoading && <option value="">Loading units...</option>}
                    {!unitsLoading && units.length === 0 && <option value="">{unitsError || 'No units available yet'}</option>}
                    {units.map(u => (
                      <option key={u.id} value={u.id}>
                        {u.name} - UGX {u.price.toLocaleString()}/mo ({u.location})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ marginBottom: '20px' }}>
                  <label style={{ display: 'block', fontWeight: 'bold', fontSize: '14px', marginBottom: '8px', color: '#333' }}>🗓️ Tick Month(s) You Are Paying For:</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
                    {monthsList.map(m => {
                      const isSelected = selectedMonths.includes(m);
                      return (
                        <div 
                          key={m}
                          onClick={() => handleMonthToggle(m)}
                          style={{ 
                            border: isSelected ? '2px solid #133e38' : '1px solid #ddd', 
                            borderRadius: '8px', 
                            padding: '10px 8px', 
                            textAlign: 'center', 
                            cursor: 'pointer', 
                            backgroundColor: isSelected ? '#eef4f3' : '#fafafa',
                            fontSize: '12px',
                            fontWeight: isSelected ? 'bold' : 'normal',
                            color: isSelected ? '#133e38' : '#444'
                          }}
                        >
                          <div style={{ marginBottom: '4px' }}>{isSelected ? '☑️' : '◻️'}</div>
                          {m}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div style={{ background: '#f8f9fa', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '16px', marginBottom: '20px' }}>
                  <div style={{ fontSize: '13px', color: '#666' }}>Selected: <strong>{selectedMonths.length} Month(s)</strong></div>
                  <div style={{ fontSize: '22px', fontWeight: 'bold', color: '#133e38', marginTop: '4px' }}>UGX {totalPrice.toLocaleString()}</div>
                </div>

                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontWeight: 'bold', fontSize: '14px', marginBottom: '8px', color: '#333' }}>Full Name</label>
                  <input 
                    type="text" 
                    placeholder="e.g. Abram Carter" 
                    value={tenantName}
                    onChange={(e) => setTenantName(e.target.value)}
                    required
                    style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #ccc', fontSize: '14px', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontWeight: 'bold', fontSize: '14px', marginBottom: '8px', color: '#333' }}>Email Address</label>
                  <input 
                    type="email" 
                    placeholder="e.g. name@example.com" 
                    value={tenantEmail}
                    onChange={(e) => setTenantEmail(e.target.value)}
                    required
                    style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #ccc', fontSize: '14px', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontWeight: 'bold', fontSize: '14px', marginBottom: '8px', color: '#333' }}>Mobile Money Phone Number</label>
                  <input 
                    type="text" 
                    placeholder="e.g. 0770000000" 
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    required
                    style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #ccc', fontSize: '14px', boxSizing: 'border-box' }}
                  />
                </div>

                <div style={{ marginBottom: '24px' }}>
                  <label style={{ display: 'block', fontWeight: 'bold', fontSize: '14px', marginBottom: '8px', color: '#333' }}>Payment Network</label>
                  <select 
                    value={paymentProvider}
                    onChange={(e) => setPaymentProvider(e.target.value)}
                    style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #ccc', fontSize: '14px', backgroundColor: '#fff' }}
                  >
                    <option value="MTN Mobile Money">MTN Mobile Money</option>
                    <option value="Airtel Money">Airtel Money</option>
                  </select>
                </div>

                {paymentError && <div style={{ backgroundColor: '#f8d7da', color: '#842029', padding: '10px', borderRadius: '6px', fontSize: '13px', marginBottom: '16px' }}>{paymentError}</div>}

                <button 
                  type="submit" 
                  style={{ width: '100%', background: '#133e38', color: 'white', border: 'none', padding: '14px', borderRadius: '8px', fontSize: '16px', fontWeight: 'bold', cursor: 'pointer' }}
                >
                  Pay UGX {totalPrice.toLocaleString()} Now
                </button>
              </form>
            )}

            {paymentStep === 'processing' && (
              <div style={{ textAlign: 'center', padding: '40px 0' }}>
                <div style={{ fontSize: '40px', marginBottom: '16px' }}>📱</div>
                <h3 style={{ color: '#133e38', marginBottom: '8px' }}>Sending Mobile Money Prompt...</h3>
                <p style={{ color: '#666', fontSize: '14px' }}>Please check your phone ({phoneNumber}) and enter your PIN.</p>
              </div>
            )}

            {paymentStep === 'receipt' && receiptData && (
              <div style={{ border: '2px dashed #133e38', borderRadius: '12px', padding: '20px', backgroundColor: '#fafcfb' }}>
                <div style={{ textAlign: 'center', borderBottom: '1px solid #ddd', paddingBottom: '12px', marginBottom: '16px' }}>
                  <h3 style={{ margin: 0, color: '#133e38' }}>Beverly Kiko Housing Uganda</h3>
                  <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#666' }}>Official Rent Payment Receipt</p>
                  <div style={{ display: 'inline-block', backgroundColor: '#d1e7dd', color: '#0f5132', padding: '4px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 'bold', marginTop: '8px' }}>
                    PAID & VERIFIED ✓
                  </div>
                </div>

                <div style={{ fontSize: '13px', color: '#333', display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '20px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Transaction ID:</span> <strong>{receiptData.txId}</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Tenant Name:</span> <strong>{receiptData.tenantName}</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Housing Unit:</span> <strong>{receiptData.unitName}</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Month(s) Covered:</span> <strong style={{ textAlign: 'right', maxWidth: '180px' }}>{receiptData.months.join(', ')}</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Network:</span> <strong>{receiptData.network} ({receiptData.phone})</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Date & Time:</span> <strong>{receiptData.date}</strong></div>
                  <hr style={{ border: '0', borderTop: '1px solid #ddd', margin: '4px 0' }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '16px', color: '#133e38' }}><span>Total Paid:</span> <strong>UGX {receiptData.total.toLocaleString()}</strong></div>
                </div>

                <div style={{ display: 'flex', gap: '10px' }}>
                  <button 
                    onClick={() => window.print()}
                    style={{ flex: 1, backgroundColor: '#333', color: 'white', border: 'none', padding: '10px', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px' }}
                  >
                    🖨️ Print Receipt
                  </button>
                  <button 
                    onClick={() => setPaymentStep('form')}
                    style={{ flex: 1, backgroundColor: '#133e38', color: 'white', border: 'none', padding: '10px', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px' }}
                  >
                    New Payment
                  </button>
                </div>
              </div>
            )}

          </div>
        )}

        {/* LANDLORD PORTAL TAB */}
        {activeTab === 'landlord' && (
          <div>
            {!landlordLoggedIn ? (
              <div style={{ background: 'white', borderRadius: '12px', padding: '24px', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}>
                <h2 style={{ fontSize: '20px', color: '#133e38', marginBottom: '4px' }}>🔒 Landlord Portal Login</h2>
                <p style={{ fontSize: '13px', color: '#666', marginBottom: '20px' }}>Authorized access for property administrators.</p>
                
                {loginError && <div style={{ backgroundColor: '#f8d7da', color: '#842029', padding: '10px', borderRadius: '6px', fontSize: '13px', marginBottom: '16px' }}>{loginError}</div>}

                <form onSubmit={handleLandlordLogin}>
                  <div style={{ marginBottom: '16px' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 'bold', marginBottom: '6px' }}>Username</label>
                    <input 
                      type="text" 
                      value={username} 
                      onChange={(e) => setUsername(e.target.value)} 
                      placeholder="Username"
                      autoComplete="username"
                      required
                      style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div style={{ marginBottom: '20px' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 'bold', marginBottom: '6px' }}>Password</label>
                    <input 
                      type="password" 
                      value={password} 
                      onChange={(e) => setPassword(e.target.value)} 
                      placeholder="Password"
                      autoComplete="current-password"
                      required
                      style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #ccc', boxSizing: 'border-box' }}
                    />
                  </div>
                  <button type="submit" style={{ width: '100%', backgroundColor: '#133e38', color: 'white', border: 'none', padding: '12px', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>
                    Login to Admin Dashboard
                  </button>
                </form>
              </div>
            ) : (
              <AdminDashboard
                units={units}
                payments={payments}
                onLogout={handleLandlordLogout}
                onRefresh={loadAdminData}
              />
            )}
          </div>
        )}

      </main>

      {/* Floating Gospel Ambient Player Bar */}
      {!(activeTab === 'landlord' && landlordLoggedIn) && <div style={{ position: 'fixed', bottom: '16px', left: '50%', transform: 'translateX(-50%)', backgroundColor: '#133e38', color: 'white', padding: '10px 20px', borderRadius: '30px', display: 'flex', alignItems: 'center', gap: '16px', boxShadow: '0 4px 12px rgba(0,0,0,0.2)', zIndex: 1000 }}>
        <div style={{ fontSize: '13px', fontWeight: '500', display: 'flex', alignItems: 'center', gap: '6px' }}>
          🎵 Gospel Ambient Player
        </div>
        <button 
          onClick={togglePlay}
          style={{ backgroundColor: 'white', color: '#133e38', border: 'none', padding: '6px 16px', borderRadius: '20px', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}
        >
          {isPlaying ? '⏸️ Pause' : '▶ Play'}
        </button>
      </div>}

    </div>
  );
}