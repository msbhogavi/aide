const FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';

export class Spinner {
  private interval: ReturnType<typeof setInterval> | null = null;
  private frame = 0;

  start(message: string): void {
    this.stop();
    process.stdout.write(`${DIM}${FRAMES[0]} ${message}${RESET}`);
    this.interval = setInterval(() => {
      this.frame = (this.frame + 1) % FRAMES.length;
      process.stdout.write(`\r${DIM}${FRAMES[this.frame]} ${message}${RESET}`);
    }, 80);
  }

  stop(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
      process.stdout.write('\r\x1b[K');
    }
  }
}
