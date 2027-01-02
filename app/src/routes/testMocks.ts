export const pwaModule = {
  useRegisterSW: () => ({
    needRefresh: [false, () => undefined],
    offlineReady: [false, () => undefined],
    updateServiceWorker: () => Promise.resolve(),
  }),
};

export const signedOutAuthModule = {
  useAuth: () => ({
    status: "signed-out",
    uid: null,
    displayName: null,
    email: null,
    error: null,
    signIn: () => Promise.resolve(),
    signOut: () => Promise.resolve(),
  }),
};

export const scoutRemoteModule = {
  watchScoutConfig: () => () => undefined,
  watchActiveEvent: () => () => undefined,
  watchEventEntries: () => () => undefined,
  fetchTbaKey: () => Promise.resolve(null),
};

export const outboxModule = {
  dismissFinished: () => undefined,
  dismissItem: () => undefined,
  enqueueWrite: () => Promise.resolve("id"),
};
