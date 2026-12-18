export class LogCache<V> extends Map<string, V> {
  private oldest?: MapIterator<string>;

  constructor(private readonly limit: number) {
    super();
  }

  override set(key: string, value: V): this {
    if (this.delete(key) || this.size < this.limit) {
      this.oldest = undefined;
    } else {
      this.oldest ??= this.keys();
      this.delete(this.oldest.next().value!);
    }
    return super.set(key, value);
  }

  override clear(): void {
    this.oldest = undefined;
    super.clear();
  }
}
