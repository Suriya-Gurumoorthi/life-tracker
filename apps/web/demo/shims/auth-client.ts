/** The demo has no accounts: signing out just reloads the sample data. */
export const authClient = {
  signOut: async () => {
    location.hash = "#/today";
    location.reload();
  },
};
