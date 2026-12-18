import React from 'react';
import {APP_CONFIG} from '../config/constants';

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{children: React.ReactNode}, State> {
  public state: State = {hasError: false};

  public static getDerivedStateFromError(): State {
    return {hasError: true};
  }

  public componentDidCatch(error: Error): void {
    console.error('Busly runtime error:', error);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-splash-sky p-6">
          <div className="dialog-body-pale max-w-xs w-full p-6 flex flex-col items-center gap-4 text-center">
            <h1 className="font-display text-[#1B4E9B] text-3xl">{APP_CONFIG.NAME}</h1>
            <p className="text-[#234373] font-body text-sm font-semibold">
              Something unexpected happened. Tap below to restart the game safely.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="glossy-green w-full min-h-[54px] rounded-2xl text-white font-display text-xl stroke-green cursor-pointer"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
