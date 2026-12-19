export type Row = {
  id: number;
  price: bigint;
  creativeId: number;
  endTime: number;
  advertiser: string;
};
export type Snapshot = { timestamp: number; rows: Row[] };
export function market(address: string): {
  read(): Promise<Snapshot>;
  connect(provider: unknown): Promise<string>;
  rent(
    provider: unknown,
    account: string,
    id: number,
    creative: number,
    price: bigint,
    onHash: (hash: string) => void,
  ): Promise<string>;
  verify(
    hash: string,
    account: string,
    id: number,
    creative: number,
    price: bigint,
  ): Promise<string>;
};
