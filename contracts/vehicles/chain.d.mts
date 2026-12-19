import type { EIP1193Provider } from 'viem';
export type Provider = EIP1193Provider;
export function validAddress(value: unknown): value is string;
export function formatEther(value: bigint): string;
export function garageChain(
  address: string,
  provider: Provider,
): {
  check(): Promise<void>;
  price(id: bigint): Promise<bigint>;
  owns(account: string, id: bigint): Promise<boolean>;
  prepare(
    account: string,
    id: bigint,
    value: bigint,
  ): Promise<() => Promise<string>>;
  receipt(
    hash: string,
    account: string,
    id: bigint,
    value: bigint,
  ): Promise<'confirmed' | 'reverted' | 'invalid'>;
};
