// State for the "new version available" prompt, kept pure so it can be tested without a
// browser. The component maps phases to UI and performs the side effects noted below.

export type UpdatePhase =
  /** Nothing waiting. */
  | 'idle'
  /** A new worker is installed and waiting: show the prompt. */
  | 'available'
  /** The user closed the prompt; the new version activates when every tab is closed. */
  | 'dismissed'
  /** The user chose Reload: SKIP_WAITING was posted, waiting for the new worker to take over. */
  | 'applying'
  /** The page is reloading (done once). */
  | 'reloading';

export interface UpdateState {
  readonly phase: UpdatePhase;
  /** Whether a worker controlled this page when it loaded (false on the very first install). */
  readonly wasControlled: boolean;
}

export type UpdateEvent =
  | { readonly type: 'waiting' }
  | { readonly type: 'dismiss' }
  | { readonly type: 'accept' }
  | { readonly type: 'controllerchange' };

export function initialUpdateState(wasControlled: boolean): UpdateState {
  return { phase: 'idle', wasControlled };
}

export function updateReducer(state: UpdateState, event: UpdateEvent): UpdateState {
  switch (event.type) {
    case 'waiting':
      // Only offer an update to a page that already runs a worker; the first install
      // just takes over quietly. A newer worker after a dismissal is offered again.
      if (!state.wasControlled) return state;
      // While applying, a newer deploy may have replaced the worker that was told to skip
      // waiting; offer the newer one rather than waiting forever.
      return state.phase === 'reloading' ? state : { ...state, phase: 'available' };
    case 'dismiss':
      return state.phase === 'available' ? { ...state, phase: 'dismissed' } : state;
    case 'accept':
      // Side effect: post SKIP_WAITING to the waiting worker.
      return state.phase === 'available' ? { ...state, phase: 'applying' } : state;
    case 'controllerchange':
      // Side effect: reload. Another tab may have accepted the update, so any page that
      // was already controlled reloads too, but never twice and never on first install.
      if (state.phase === 'reloading') return state;
      // First install: the worker just claimed this page. No reload, but from now on the
      // page is controlled, so later versions are offered here too.
      if (!state.wasControlled && state.phase === 'idle') return { ...state, wasControlled: true };
      return { ...state, phase: 'reloading' };
  }
}

export const isPromptVisible = (phase: UpdatePhase): boolean => phase === 'available' || phase === 'applying';
