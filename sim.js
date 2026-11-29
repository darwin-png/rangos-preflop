// Worker: simula una parte de las manos y va mandando el avance.
importScripts('motor.js');
onmessage = e => {
  const { H, V, bd, samples } = e.data;
  const job = Motor.equityJob(H, V, bd, { samples, exactLimit: 1 });
  while (!job.st.done) {
    job.step(200000);
    const s = job.st;
    postMessage({ n: s.n, win: s.win, tie: s.tie, lose: s.lose, hc: Array.from(s.hc), vc: Array.from(s.vc), done: s.done });
  }
};
