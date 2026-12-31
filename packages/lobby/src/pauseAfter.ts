/** Waits before trying something again, for twice as long after each attempt. */
export async function pauseAfter(attempt: number, firstMs: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, firstMs * 2 ** (attempt - 1)));
}
