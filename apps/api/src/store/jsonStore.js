import fs from 'node:fs/promises';

export class JsonStore {
  constructor({ filePath }) {
    this.filePath = filePath;
    this._writeQueue = Promise.resolve();
  }

  async read() {
    const raw = await fs.readFile(this.filePath, 'utf8');
    return JSON.parse(raw);
  }

  async write(nextDb) {
    const data = JSON.stringify(nextDb, null, 2) + '\n';

    this._writeQueue = this._writeQueue.then(() => fs.writeFile(this.filePath, data, 'utf8'));
    return this._writeQueue;
  }

  async update(mutator) {
    const db = await this.read();
    const nextDb = await mutator(structuredClone(db));
    await this.write(nextDb);
    return nextDb;
  }
}
