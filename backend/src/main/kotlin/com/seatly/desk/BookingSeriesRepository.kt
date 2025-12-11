package com.seatly.desk

import io.micronaut.data.annotation.Repository
import io.micronaut.data.jpa.repository.JpaRepository
import jakarta.persistence.*
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime

@Repository
interface BookingSeriesRepository : JpaRepository<BookingSeries, Long>

@Entity
@Table(name = "booking_series")
data class BookingSeries(
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    val id: Long? = null,
    @Column(name = "user_id", nullable = false)
    val userId: Long,
    @Column(name = "desk_id", nullable = false)
    val deskId: Long,
    @Column(name = "recurrence_type", nullable = false)
    val recurrenceType: String = "WEEKLY",
    @Column(name = "start_date", nullable = false)
    val startDate: LocalDate,
    @Column(name = "end_date", nullable = false)
    val endDate: LocalDate,
    @Column(name = "day_of_week", nullable = false)
    val dayOfWeek: Int,
    @Column(name = "time_start", nullable = false)
    val timeStart: LocalTime,
    @Column(name = "time_end", nullable = false)
    val timeEnd: LocalTime,
    @Column(name = "created_at", nullable = false)
    val createdAt: LocalDateTime = LocalDateTime.now(),
)
