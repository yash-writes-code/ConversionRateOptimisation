export class PipelineError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.name = "PipelineError";
    this.statusCode = statusCode;
  }
}
