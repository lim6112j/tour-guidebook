export class NotFoundError extends Error {
  constructor(message = "리소스를 찾을 수 없습니다.") {
    super(message);
    this.name = "NotFoundError";
  }
}

export class ProviderTimeoutError extends Error {
  constructor(message = "외부 AI 응답 시간이 초과되었습니다.") {
    super(message);
    this.name = "ProviderTimeoutError";
  }
}

export class SceneGenerationError extends Error {
  constructor(message = "장면 이미지를 생성하지 못했습니다.") {
    super(message);
    this.name = "SceneGenerationError";
  }
}

export class ValidationError extends Error {
  constructor(message = "입력값이 올바르지 않습니다.") {
    super(message);
    this.name = "ValidationError";
  }
}

export class QuotaExceededError extends Error {
  constructor(message = "생성 한도를 초과했습니다.") {
    super(message);
    this.name = "QuotaExceededError";
  }
}

export class ConflictError extends Error {
  constructor(message = "이미 진행 중인 생성 작업이 있습니다.") {
    super(message);
    this.name = "ConflictError";
  }
}

export class UnauthorizedError extends Error {
  constructor(message = "로그인이 필요합니다.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class PayloadTooLargeError extends Error {
  constructor(message = "요청 본문이 너무 큽니다.") {
    super(message);
    this.name = "PayloadTooLargeError";
  }
}
