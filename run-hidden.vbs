Set WshShell = CreateObject("WScript.Shell")
' Run node with the proxy script, completely hidden (0 = SW_HIDE)
WshShell.Run "node """ & WScript.Arguments(0) & """", 0, False