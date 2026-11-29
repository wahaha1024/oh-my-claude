# omp-dividers

An optional **mod** for Claude Code (terminal v2.1.287+) that draws OMP-style turn dividers in the transcript:

- a rounded `◕‿◕ THINKING DONE · N chars ◕‿◕` box when a turn thought before answering;
- a centered `◕‿◕ FINAL ANSWER ◕‿◕` divider;
- a per-turn stats line under the answer: time, duration, input/output tokens, cache tokens, per-step time and tokens/second.

It needs no configuration. Install it from the same marketplace as the status line:

```
/plugin install omp-dividers@oh-my-claude
```

Or load it without installing:

```bash
claude --plugin-dir <path-to-this-folder>
```

The mod only changes how the transcript is drawn. The status line itself lives in the parent plugin.
