import React from 'react';
import { clearAllPortalStorage } from '../services/storage';

interface Props {
  children: React.ReactNode;
  scopeLabel?: string;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || '發生未預期之介面渲染異常',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[ErrorBoundary]', this.props.scopeLabel || 'ROOT', error, info);
  }

  handleResetCache = () => {
    void clearAllPortalStorage().finally(() => {
      window.location.reload();
    });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100dvh',
            display: 'grid',
            placeItems: 'center',
            padding: '24px',
            backgroundColor: 'var(--ef-bg-canvas, #ffffff)',
            color: 'var(--ef-ink-primary, #191919)',
          }}
        >
          <div className="ef-modal" style={{ transform: 'none', maxWidth: 560 }}>
            <div className="ef-modal__hazard-bar" aria-hidden="true" />
            <div className="ef-modal__header">
              <div>
                <div className="ef-modal__code" style={{ color: 'var(--ef-danger)' }}>
                  [ ERROR BOUNDARY // {this.props.scopeLabel || 'SYSTEM ROOT'} ]
                </div>
                <strong>系統偵測到介面渲染異常並已自動隔離</strong>
              </div>
            </div>
            <div className="ef-modal__body plt-stack">
              <div className="ef-alert ef-alert--danger">
                <span className="ef-alert__bar" />
                <div>
                  <strong>錯誤訊息</strong>
                  <div className="ef-mono" style={{ fontSize: 'var(--ef-text-sm)', marginTop: 4 }}>
                    {this.state.errorMessage}
                  </div>
                </div>
                <span />
              </div>
              <p className="ef-help" style={{ margin: 0 }}>
                請先嘗試重新整理頁面；如因本機快取資料格式變更所致，可點擊「重置本機快取並重載」。
              </p>
            </div>
            <div className="ef-modal__footer">
              <button
                type="button"
                className="ef-btn ef-btn--light ef-btn--sm"
                onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              >
                嘗試恢復介面
              </button>
              <button
                type="button"
                className="ef-btn ef-btn--danger ef-btn--sm"
                onClick={this.handleResetCache}
              >
                重置本機快取並重載
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
