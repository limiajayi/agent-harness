export type RunOutput = {
    stdout: string;
    stderr: string;
    exitCode: number;
};

export type RunProcess = (file: string, args: string[]) => Promise<RunOutput>;

export type SandboxOptions = {
    container: string;
    timeoutMs: number;
    run: RunProcess;
};

export async function runInSandbox(
    command: string,
    options: SandboxOptions,
): Promise<RunOutput> {
    return options.run("docker", [
        "exec",
        options.container,
        "timeout",
        "-k",
        "5",
        (options.timeoutMs / 1_000).toString(),
        "bash",
        "-c",
        command,
    ]);
}
