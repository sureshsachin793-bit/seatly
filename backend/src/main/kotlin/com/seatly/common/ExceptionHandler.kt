package com.seatly.common

import io.micronaut.context.annotation.Requires
import io.micronaut.http.HttpRequest
import io.micronaut.http.HttpResponse
import io.micronaut.http.annotation.Produces
import io.micronaut.http.server.exceptions.ExceptionHandler
import io.micronaut.serde.annotation.Serdeable
import jakarta.inject.Singleton

@Produces
@Singleton
@Requires(classes = [IllegalStateException::class, ExceptionHandler::class])
class IllegalStateExceptionHandler :
  ExceptionHandler<IllegalStateException, HttpResponse<ErrorResponse>> {
  override fun handle(
    request: HttpRequest<*>,
    exception: IllegalStateException,
  ): HttpResponse<ErrorResponse> {
    return HttpResponse.badRequest(
      ErrorResponse(
        message = exception.message ?: "An error occurred",
      ),
    )
  }
}

@Produces
@Singleton
@Requires(classes = [IllegalArgumentException::class, ExceptionHandler::class])
class IllegalArgumentExceptionHandler :
  ExceptionHandler<IllegalArgumentException, HttpResponse<ErrorResponse>> {
  override fun handle(
    request: HttpRequest<*>,
    exception: IllegalArgumentException,
  ): HttpResponse<ErrorResponse> {
    return HttpResponse.badRequest(
      ErrorResponse(
        message = exception.message ?: "Invalid request",
      ),
    )
  }
}

@Serdeable
data class ErrorResponse(
  val message: String,
)
