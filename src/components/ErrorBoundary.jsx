import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          background: '#f8fafc',
          color: '#1e293b',
          fontFamily: 'Noto Sans Lao, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif'
        }}>
          <div style={{
            maxWidth: '460px',
            width: '100%',
            background: '#ffffff',
            borderRadius: '16px',
            padding: '32px 24px',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.08)',
            textAlign: 'center',
            border: '1px solid #e2e8f0'
          }}>
            <div style={{ fontSize: '3rem', marginBottom: '12px' }}>⚠️</div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', marginBottom: '8px' }}>
              ເກີດຂໍ້ຜິດພາດໃນການສະແດງຜົນ
            </h2>
            <p style={{ fontSize: '0.88rem', color: '#64748b', lineHeight: 1.6, marginBottom: '20px' }}>
              ລະບົບບໍ່ສາມາດສະແດງໜ້ານີ້ໄດ້ໃນຂະນະນີ້ ກະລຸນາກົດໂຫຼດຄືນໃໝ່ ຫຼື ກັບຄືນສູ່ໜ້າຫຼັກ
            </p>
            {this.state.error && (
              <details style={{
                textAlign: 'left',
                background: '#f1f5f9',
                padding: '10px 14px',
                borderRadius: '8px',
                fontSize: '0.75rem',
                color: '#dc2626',
                marginBottom: '20px',
                cursor: 'pointer'
              }}>
                <summary style={{ fontWeight: 600, color: '#475569' }}>ລາຍລະອຽດຂໍ້ຜິດພາດ (Debug Info)</summary>
                <pre style={{ marginTop: '8px', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
                  {String(this.state.error?.message || this.state.error)}
                </pre>
              </details>
            )}
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button
                type="button"
                style={{
                  background: '#1b4332',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '10px 20px',
                  fontWeight: 700,
                  fontSize: '0.9rem',
                  cursor: 'pointer'
                }}
                onClick={() => window.location.reload()}
              >
                🔄 ໂຫຼດຄືນໃໝ່
              </button>
              <button
                type="button"
                style={{
                  background: '#e2e8f0',
                  color: '#334155',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '10px 20px',
                  fontWeight: 700,
                  fontSize: '0.9rem',
                  cursor: 'pointer'
                }}
                onClick={() => {
                  window.location.href = window.location.origin;
                }}
              >
                🏠 ໜ້າຫຼັກ
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
