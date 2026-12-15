const secrets = new Map<string, unknown>();

export default {
  getSecret: async (key: string) => secrets.get(key),
  setSecret: async (key: string, value: unknown) => void secrets.set(key, value)
};
