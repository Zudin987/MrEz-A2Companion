# Experimental event input

Open Experimental in the dashboard. Enter a hexadecimal 16-bit packet opcode, choose a keyboard key or mouse button, and select a 10 ms, 1 second, or random 10–2000 ms delay. Use Troubleshooting's local event sample to identify opcodes. Up to 32 rules are stored in dashboard local storage. Start a session manually after connecting; it does not auto-arm on launch or reconnect. Stop all rules before editing.

Input requires the foreground AION 2 window at detection and execution. Mouse clicks use the current cursor position. Pending events are bounded to one per rule, and global input rate is capped at one action per 50 ms; stale events, observed focus changes, held keys and disconnects cancel actions. Windows input acceptance and exact delay are not guaranteed. Opcode matches do not distinguish packet fields or event ownership. No packet payloads are stored by this feature. Game automation may be prohibited; use only where permitted. No anti-cheat bypass or process injection is included.

Native unit tests cover supported input codes, arbitrary opcodes, and delay bounds. A Windows live test is necessary to verify actual game input and foreground behavior.
