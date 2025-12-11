package com.seatly.desk

import jakarta.inject.Singleton
import jakarta.transaction.Transactional
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.temporal.ChronoUnit

@Singleton
open class DeskManager(
  private val deskRepository: DeskRepository,
  private val bookingRepository: BookingRepository,
  private val bookingSeriesRepository: BookingSeriesRepository,
) {
  fun createDesk(command: CreateDeskCommand): DeskDto {
    val desk =
      Desk(
        name = command.name,
        location = command.location,
      )

    val savedDesk = deskRepository.save(desk)
    return DeskDto.from(savedDesk)
  }

  fun listDesks(): List<DeskDto> = deskRepository.findAll().map { DeskDto.from(it) }

  fun listDeskAvailability(
    deskId: Long,
    startAt: LocalDateTime,
    endAt: LocalDateTime,
  ): List<AvailabilityDto> {
    require(!endAt.isBefore(startAt)) {
      "endAt must not be before startAt"
    }

    val normalizedRequestedStart = startAt.truncatedTo(ChronoUnit.MINUTES)
    val normalizedRequestedEnd = endAt.truncatedTo(ChronoUnit.MINUTES)

    val windowStart = normalizedRequestedStart.roundDownToHalfHour()
    val windowEnd = normalizedRequestedEnd.roundUpToHalfHour()

    if (!windowStart.isBefore(windowEnd)) {
      return emptyList()
    }

    val bookings =
      bookingRepository.findOverlappingBookings(
        deskId = deskId,
        startAt = windowStart,
        endAt = windowEnd,
      )

    val slots = mutableListOf<AvailabilityDto>()
    var slotStart = windowStart
    val slotMinutes = 30L

    while (slotStart.isBefore(windowEnd)) {
      val slotEnd = slotStart.plusMinutes(slotMinutes)

      val isBooked =
        bookings.any { booking ->
          booking.startAt.isBefore(slotEnd) && booking.endAt.isAfter(slotStart)
        }

      val status =
        if (isBooked) AvailabilityStatus.BOOKED else AvailabilityStatus.AVAILABLE

      slots.add(
        AvailabilityDto(
          startAt = slotStart,
          endAt = slotEnd,
          status = status,
        ),
      )

      slotStart = slotEnd
    }

    return slots
  }

  fun createBooking(command: CreateBookingCommand): BookingDto {
    require(command.startAt.isBefore(command.endAt)) {
      "startAt must be before endAt"
    }

    val normalizedStart = command.startAt.truncatedTo(ChronoUnit.MINUTES)
    val normalizedEnd = command.endAt.truncatedTo(ChronoUnit.MINUTES)

    if (bookingRepository.existsOverlappingBooking(command.deskId, normalizedStart, normalizedEnd)) {
      throw IllegalStateException("Desk is already booked for the given time range")
    }

    val booking =
      Booking(
        deskId = command.deskId,
        userId = command.userId,
        startAt = normalizedStart,
        endAt = normalizedEnd,
      )

    val savedBooking = bookingRepository.save(booking)
    return BookingDto.from(savedBooking)
  }

  @Transactional
  open fun createRecurringBooking(command: CreateRecurringBookingCommand): RecurringBookingResultDto {
    require(command.startDate.isBefore(command.endDate) || command.startDate.isEqual(command.endDate)) {
      "startDate must not be after endDate"
    }
    require(command.timeStart.isBefore(command.timeEnd)) {
      "timeStart must be before timeEnd"
    }

    // 1. Calculate all weekly occurrence dates
    val occurrences =
      calculateWeeklyOccurrences(
        dayOfWeek = command.dayOfWeek,
        startDate = command.startDate,
        endDate = command.endDate,
      )

    require(occurrences.isNotEmpty()) {
      "No occurrences found for the given date range and day of week"
    }

    // 2. Validate ALL occurrences upfront (all-or-nothing)
    for (date in occurrences) {
      val startAt = LocalDateTime.of(date, command.timeStart)
      val endAt = LocalDateTime.of(date, command.timeEnd)

      if (bookingRepository.existsOverlappingBooking(command.deskId, startAt, endAt)) {
        throw IllegalStateException(
          "Desk is already booked on $date from ${command.timeStart} to ${command.timeEnd}",
        )
      }
    }

    // 3. Create series metadata record
    val series =
      BookingSeries(
        userId = command.userId,
        deskId = command.deskId,
        recurrenceType = "WEEKLY",
        startDate = command.startDate,
        endDate = command.endDate,
        dayOfWeek = command.dayOfWeek.value,
        timeStart = command.timeStart,
        timeEnd = command.timeEnd,
      )
    val savedSeries = bookingSeriesRepository.save(series)

    // 4. Create all individual bookings
    val bookings =
      occurrences.map { date ->
        val booking =
          Booking(
            deskId = command.deskId,
            userId = command.userId,
            startAt = LocalDateTime.of(date, command.timeStart),
            endAt = LocalDateTime.of(date, command.timeEnd),
            seriesId = savedSeries.id,
          )
        bookingRepository.save(booking)
      }

    return RecurringBookingResultDto(
      seriesId = savedSeries.id!!,
      bookings = bookings.map { BookingDto.from(it) },
    )
  }

  private fun calculateWeeklyOccurrences(
    dayOfWeek: DayOfWeek,
    startDate: LocalDate,
    endDate: LocalDate,
  ): List<LocalDate> {
    val occurrences = mutableListOf<LocalDate>()
    var current = startDate

    // Find first occurrence on or after startDate
    while (current.dayOfWeek != dayOfWeek) {
      current = current.plusDays(1)
    }

    // Collect all weekly occurrences that fall within the date range
    while (!current.isAfter(endDate)) {
      occurrences.add(current)
      current = current.plusWeeks(1)
    }

    return occurrences
  }
}

private fun LocalDateTime.roundDownToHalfHour(): LocalDateTime {
  val minute = if (this.minute < 30) 0 else 30
  return this
    .withMinute(minute)
    .withSecond(0)
    .withNano(0)
}

private fun LocalDateTime.roundUpToHalfHour(): LocalDateTime {
  val needsIncrement = this.minute % 30 != 0 || this.second != 0 || this.nano != 0
  val base =
    if (needsIncrement) this.plusMinutes(30 - (this.minute % 30).toLong()) else this
  val minute = if (base.minute < 30) 0 else 30
  return base
    .withMinute(minute)
    .withSecond(0)
    .withNano(0)
}

data class CreateDeskCommand(
  val name: String,
  val location: String?,
)

data class DeskDto(
  val id: Long,
  val name: String,
  val location: String?,
) {
  companion object {
    fun from(desk: Desk): DeskDto =
      DeskDto(
        id = desk.id!!,
        name = desk.name,
        location = desk.location,
      )
  }
}

data class AvailabilityDto(
  val startAt: LocalDateTime,
  val endAt: LocalDateTime,
  val status: AvailabilityStatus,
)

data class CreateBookingCommand(
  val deskId: Long,
  val userId: Long,
  val startAt: LocalDateTime,
  val endAt: LocalDateTime,
)

data class BookingDto(
  val id: Long,
  val deskId: Long,
  val userId: Long,
  val startAt: LocalDateTime,
  val endAt: LocalDateTime,
  val seriesId: Long? = null,
) {
  companion object {
    fun from(booking: Booking): BookingDto =
      BookingDto(
        id = booking.id!!,
        deskId = booking.deskId,
        userId = booking.userId,
        startAt = booking.startAt,
        endAt = booking.endAt,
        seriesId = booking.seriesId,
      )
  }
}

data class CreateRecurringBookingCommand(
  val deskId: Long,
  val userId: Long,
  val dayOfWeek: DayOfWeek,
  val startDate: LocalDate,
  val endDate: LocalDate,
  val timeStart: LocalTime,
  val timeEnd: LocalTime,
)

data class RecurringBookingResultDto(
  val seriesId: Long,
  val bookings: List<BookingDto>,
)
