//go:build !linux

package main

// Sessions depend on Linux namespaces, cgroups, and PTYs in the execution VM.
func sessionCommand(args []string) int { return 1 }
