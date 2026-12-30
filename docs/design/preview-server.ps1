$root = 'C:\Users\feoni\ClaudeBest\DayPlanner\docs\design'
$listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, 8765)
$listener.Start()
while ($true) {
    $client = $listener.AcceptTcpClient()
    try {
        $stream = $client.GetStream()
        $reader = New-Object System.IO.StreamReader($stream)
        $first = $reader.ReadLine()
        $path = '/'
        if ($first -match '^GET\s+([^\s]+)') { $path = $Matches[1] }
        $l = $reader.ReadLine()
        while ($null -ne $l -and $l -ne '') { $l = $reader.ReadLine() }
        $file = if ($path -like '/light*') { 'mockup-light-tech.html' } else { 'mockup-iron.html' }
        $full = Join-Path $root $file
        $bytes = [System.Text.Encoding]::UTF8.GetBytes((Get-Content -Raw -Encoding UTF8 $full))
        $header = "HTTP/1.1 200 OK`r`nContent-Type: text/html; charset=utf-8`r`nContent-Length: $($bytes.Length)`r`nConnection: close`r`n`r`n"
        $hb = [System.Text.Encoding]::ASCII.GetBytes($header)
        $stream.Write($hb, 0, $hb.Length)
        $stream.Write($bytes, 0, $bytes.Length)
        $stream.Flush()
    } catch {}
    $client.Close()
}
