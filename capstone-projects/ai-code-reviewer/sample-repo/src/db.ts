export const db = {
  async query(sql: string): Promise<unknown[]> {
    return sql ? [] : [];
  },
};
