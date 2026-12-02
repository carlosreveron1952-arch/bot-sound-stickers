import fs from 'fs';
import path from 'path';
import { CONFIG, TMP_DIR } from '../config.js';

class TaskQueue {
  constructor(concurrency) {
    this.concurrency = concurrency;
    this.active = 0;
    this.queue = [];
  }

  run(taskFn) {
    return new Promise((resolve, reject) => {
      this.queue.push({ taskFn, resolve, reject });
      this.#next();
    });
  }

  #next() {
    while (this.active < this.concurrency && this.queue.length > 0) {
      const { taskFn, resolve, reject } = this.queue.shift();
      this.active++;

      Promise.resolve()
        .then(taskFn)
        .then(resolve, reject)
        .finally(() => {
          this.active--;
          this.#next();
        });
    }
  }
}

export const mediaQueue = new TaskQueue(CONFIG.maxConcurrentJobs);

export function limpiarTemporales() {
  if (!fs.existsSync(TMP_DIR)) return;
  for (const file of fs.readdirSync(TMP_DIR)) {
    try {
      fs.unlinkSync(path.join(TMP_DIR, file));
    } catch {
      // Ignorar si algún archivo está ocupado
    }
  }
}