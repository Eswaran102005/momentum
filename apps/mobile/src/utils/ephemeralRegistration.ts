// Ephemeral in-memory storage for password during active registration session only.
// Never persisted to AsyncStorage or SecureStore so plaintext passwords never touch disk.
let pendingRegistrationPassword: string | null = null;

export const ephemeralRegistration = {
  setPassword(password: string): void {
    pendingRegistrationPassword = password;
  },
  getPassword(): string | undefined {
    return pendingRegistrationPassword ?? undefined;
  },
  clear(): void {
    pendingRegistrationPassword = null;
  },
};

