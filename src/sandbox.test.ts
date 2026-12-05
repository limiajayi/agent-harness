import { describe, expect, it } from "vitest";
import { type RunProcess, runInSandbox } from "./sandbox.js";

type Call = { file: string; args: string[] };

const CONTAINER = "agent-harness-sandbox";

/**
 * This stands in for execFile. The one place our code meets the outside world
 * @returns { run, calls }
 */
function fakeRun(): { run: RunProcess; calls: Call[] } {
    const calls: Call[] = [];
    const run: RunProcess = async (file: string, args: string[]) => {
        calls.push({ file, args });
        return { stdout: "", stderr: "", exitCode: 0 };
    };
    return { run, calls };
}

describe("runInSandbox", () => {
    it("passes the command to docker exec as one untouched argument", async () => {
        const { run, calls } = fakeRun();
        const command = 'echo "hi" && ls; $(whoami) `id` & dir';

        await runInSandbox(command, {
            container: CONTAINER,
            timeoutMs: 30_000,
            run,
        });

        const call = calls[0];
        expect(calls).toHaveLength(1);
        expect(call?.file).toBe("docker");
        expect(call?.args.slice(0, 2)).toEqual(["exec", CONTAINER]);
        expect(call?.args.at(-1)).toBe(command);

        expect(call?.args.filter((arg) => arg.includes("whoami"))).toEqual([
            command,
        ]);
    });

    it("wraps the command in timeout so it is stopped inside the container", async () => {
        const { run, calls } = fakeRun();

        const command = "sleep 1000";

        await runInSandbox(command, {
            container: CONTAINER,
            timeoutMs: 30_000,
            run,
        });

        console.log(calls);
        expect(calls[0]?.args).toEqual([
            "exec",
            CONTAINER,
            "timeout",
            "-k",
            "5",
            "30",
            "bash",
            "-c",
            command,
        ]);
    });
});
