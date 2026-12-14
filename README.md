# syncpad
A real-time collaborative text editor that allows multiple users to edit the same document simultaneously, with live synchronization, user presence, and automatic saving.

## LAN access (class demo)

On this PC, PowerShell **as Administrator**. Allows other laptops on the same Wi-Fi to open port 3000:

```powershell
New-NetFirewallRule -DisplayName "SyncPad 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow
```

Then `ipconfig` for this PC's IPv4, and classmates open `http://THAT_IP:3000`.

