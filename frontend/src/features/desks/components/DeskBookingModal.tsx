import React from "react";
import {
  type AvailabilitySlot,
  type DayOfWeek,
  useCreateBookingMutation,
  useCreateRecurringBookingMutation,
  useDeskAvailabilityQuery,
} from "@/features/desks/api/deskBookings";
import type {Desk} from "@/features/desks/api/desks";
import {useQueryClient} from "@tanstack/react-query";

type DeskBookingModalProps = {
  desk: Desk & { id: number };
  isOpen: boolean;
  onClose: () => void;
};

function toLocalDateTimeString(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, "0");

  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1); // 1-based
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());

  // Local datetime without timezone/offset, matches Micronaut LocalDateTime
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`;
}

function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatTimeRange(slot: AvailabilitySlot): string {
  const start = new Date(slot.startAt);
  const end = new Date(slot.endAt);

  const pad = (n: number) => n.toString().padStart(2, "0");

  const startHours = pad(start.getHours());
  const startMinutes = pad(start.getMinutes());
  const endHours = pad(end.getHours());
  const endMinutes = pad(end.getMinutes());

  return `${startHours}:${startMinutes} – ${endHours}:${endMinutes}`;
}

export const DeskBookingModal: React.FC<DeskBookingModalProps> = ({
                                                                    desk,
                                                                    isOpen,
                                                                    onClose,
                                                                  }) => {
  const queryClient = useQueryClient();
  const [selectedDate, setSelectedDate] = React.useState<Date>(() => new Date());
  const [bookingMode, setBookingMode] = React.useState<"single" | "recurring">("single");
  const [recurringForm, setRecurringForm] = React.useState({
    dayOfWeek: "MONDAY" as DayOfWeek,
    startDate: toDateInputValue(new Date()),
    endDate: toDateInputValue(new Date(Date.now() + 28 * 24 * 60 * 60 * 1000)), // 4 weeks
    timeStart: "09:00",
    timeEnd: "17:00",
  });

  const start = React.useMemo(
    () =>
      new Date(
        selectedDate.getFullYear(),
        selectedDate.getMonth(),
        selectedDate.getDate(),
        9,
        0,
        0,
        0,
      ),
    [selectedDate],
  );

  const end = React.useMemo(
    () =>
      new Date(
        selectedDate.getFullYear(),
        selectedDate.getMonth(),
        selectedDate.getDate(),
        17,
        0,
        0,
        0,
      ),
    [selectedDate],
  );

  const startAt = toLocalDateTimeString(start);
  const endAt = toLocalDateTimeString(end);

  const {
    data: availability,
    isLoading,
    isError,
    error,
  } = useDeskAvailabilityQuery(desk.id, startAt, endAt);

  const bookingMutation = useCreateBookingMutation();
  const recurringMutation = useCreateRecurringBookingMutation();
  const [bookingError, setBookingError] = React.useState<string | null>(null);

  const handleBackgroundClick: React.MouseEventHandler<HTMLDivElement> = (e) => {
    if (bookingMutation.isPending) return;
    e.stopPropagation();
    onClose();
  };

  const handleInnerClick: React.MouseEventHandler<HTMLDivElement> = (e) => {
    e.stopPropagation();
  };

  const handleBookSlot = async (slot: AvailabilitySlot) => {
    setBookingError(null);
    try {
      await bookingMutation.mutateAsync({
        deskId: desk.id,
        startAt: slot.startAt,
        endAt: slot.endAt,
      });

      // Refresh availability after successful booking
      await queryClient.invalidateQueries({
        queryKey: ["deskAvailability", desk.id, startAt, endAt],
      });

      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      setBookingError(`Could not create booking: ${message}`);
    }
  };

  const handleCreateRecurring = async () => {
    setBookingError(null);
    try {
      await recurringMutation.mutateAsync({
        deskId: desk.id,
        dayOfWeek: recurringForm.dayOfWeek,
        startDate: recurringForm.startDate,
        endDate: recurringForm.endDate,
        timeStart: recurringForm.timeStart + ":00", // Add seconds
        timeEnd: recurringForm.timeEnd + ":00",
      });

      // Refresh availability
      await queryClient.invalidateQueries({
        queryKey: ["deskAvailability"],
      });

      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      setBookingError(`Could not create recurring booking: ${message}`);
    }
  };

  const handleDateChange: React.ChangeEventHandler<HTMLInputElement> = (e) => {
    const value = e.target.value; // "yyyy-MM-dd"
    if (!value) return;
    const [year, month, day] = value.split("-").map(Number);
    // Keep local time; hours/mins defined by start/end memos.
    const newDate = new Date(year, (month ?? 1) - 1, day ?? 1);
    if (!Number.isNaN(newDate.getTime())) {
      setSelectedDate(newDate);
    }
  };

  React.useEffect(() => {
    if (isOpen) {
      setSelectedDate(new Date());
      setBookingError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0,0,0,0.4)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}
      onClick={handleBackgroundClick}
    >
      <div
        style={{
          backgroundColor: "#fff",
          padding: "1.5rem",
          borderRadius: "4px",
          width: "100%",
          maxWidth: "500px",
          boxShadow: "0 4px 10px rgba(0,0,0,0.15)",
        }}
        onClick={handleInnerClick}
      >
        <h2 style={{marginTop: 0, marginBottom: "0.75rem"}}>
          Book desk: {desk.name}
        </h2>

        {/* Booking Mode Toggle */}
        <div style={{marginBottom: "1rem", display: "flex", gap: "1rem", borderBottom: "1px solid #ddd", paddingBottom: "0.5rem"}}>
          <button
            onClick={() => setBookingMode("single")}
            style={{
              padding: "0.5rem 1rem",
              backgroundColor: bookingMode === "single" ? "#007bff" : "#f0f0f0",
              color: bookingMode === "single" ? "#fff" : "#000",
              border: "none",
              borderRadius: "4px",
              cursor: "pointer",
            }}
          >
            Single Booking
          </button>
          <button
            onClick={() => setBookingMode("recurring")}
            style={{
              padding: "0.5rem 1rem",
              backgroundColor: bookingMode === "recurring" ? "#007bff" : "#f0f0f0",
              color: bookingMode === "recurring" ? "#fff" : "#000",
              border: "none",
              borderRadius: "4px",
              cursor: "pointer",
            }}
          >
            Recurring (Weekly)
          </button>
        </div>

        {bookingMode === "single" ? (
          <>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.75rem",
                marginBottom: "0.75rem",
                fontSize: "0.9rem",
              }}
            >
              <label htmlFor="booking-date" style={{whiteSpace: "nowrap"}}>
                Date:
              </label>
              <input
                id="booking-date"
                type="date"
                value={toDateInputValue(selectedDate)}
                onChange={handleDateChange}
                style={{padding: "0.25rem 0.4rem"}}
              />
              <span style={{marginLeft: "auto"}}>
                Showing availability 09:00 – 17:00
              </span>
            </div>

        {isLoading && <p>Loading availability...</p>}

        {isError && (
          <p style={{color: "red"}}>
            Failed to load availability: {error?.message}
          </p>
        )}

        {!isLoading && !isError && (!availability || availability.length === 0) && (
          <p>No availability data for this period.</p>
        )}

        {!isLoading && !isError && availability && availability.length > 0 && (
          <div
            style={{
              maxHeight: "300px",
              overflowY: "auto",
              border: "1px solid #ddd",
              borderRadius: "4px",
            }}
          >
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "0.9rem",
              }}
            >
              <thead>
              <tr>
                <th
                  style={{
                    textAlign: "left",
                    padding: "0.5rem",
                    borderBottom: "1px solid #ddd",
                  }}
                >
                  Time
                </th>
                <th
                  style={{
                    textAlign: "left",
                    padding: "0.5rem",
                    borderBottom: "1px solid #ddd",
                  }}
                >
                  Status
                </th>
                <th
                  style={{
                    textAlign: "right",
                    padding: "0.5rem",
                    borderBottom: "1px solid #ddd",
                  }}
                >
                  Action
                </th>
              </tr>
              </thead>
              <tbody>
              {availability.map((slot, index) => {
                const isAvailable =
                  String(slot.status).toUpperCase() === "AVAILABLE";

                return (
                  <tr key={`${slot.startAt}-${slot.endAt}-${index}`}>
                    <td
                      style={{
                        padding: "0.5rem",
                        borderBottom: "1px solid #eee",
                      }}
                    >
                      {formatTimeRange(slot)}
                    </td>
                    <td
                      style={{
                        padding: "0.5rem",
                        borderBottom: "1px solid #eee",
                        textTransform: "capitalize",
                      }}
                    >
                      {slot.status.toLowerCase()}
                    </td>
                    <td
                      style={{
                        padding: "0.5rem",
                        borderBottom: "1px solid #eee",
                        textAlign: "right",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleBookSlot(slot)}
                        disabled={!isAvailable || bookingMutation.isPending}
                        style={{
                          padding: "0.3rem 0.7rem",
                          cursor:
                            isAvailable && !bookingMutation.isPending
                              ? "pointer"
                              : "not-allowed",
                        }}
                      >
                        {isAvailable ? "Book" : "Unavailable"}
                      </button>
                    </td>
                  </tr>
                );
              })}
              </tbody>
            </table>
          </div>
        )}
          </>
        ) : (
          <div style={{padding: "1rem 0"}}>
            <h3 style={{marginBottom: "1rem"}}>Create Recurring Booking</h3>

            <div style={{marginBottom: "0.75rem"}}>
              <label htmlFor="day-of-week" style={{display: "block", marginBottom: "0.25rem"}}>
                Day of Week:
              </label>
              <select
                id="day-of-week"
                value={recurringForm.dayOfWeek}
                onChange={(e) => setRecurringForm({
                  ...recurringForm,
                  dayOfWeek: e.target.value as DayOfWeek,
                })}
                style={{padding: "0.5rem", width: "100%"}}
              >
                <option value="MONDAY">Monday</option>
                <option value="TUESDAY">Tuesday</option>
                <option value="WEDNESDAY">Wednesday</option>
                <option value="THURSDAY">Thursday</option>
                <option value="FRIDAY">Friday</option>
                <option value="SATURDAY">Saturday</option>
                <option value="SUNDAY">Sunday</option>
              </select>
            </div>

            <div style={{marginBottom: "0.75rem"}}>
              <label htmlFor="start-date" style={{display: "block", marginBottom: "0.25rem"}}>
                Start Date:
              </label>
              <input
                id="start-date"
                type="date"
                value={recurringForm.startDate}
                onChange={(e) => setRecurringForm({
                  ...recurringForm,
                  startDate: e.target.value,
                })}
                style={{padding: "0.5rem", width: "100%"}}
              />
            </div>

            <div style={{marginBottom: "0.75rem"}}>
              <label htmlFor="end-date" style={{display: "block", marginBottom: "0.25rem"}}>
                End Date:
              </label>
              <input
                id="end-date"
                type="date"
                value={recurringForm.endDate}
                onChange={(e) => setRecurringForm({
                  ...recurringForm,
                  endDate: e.target.value,
                })}
                style={{padding: "0.5rem", width: "100%"}}
              />
            </div>

            <div style={{marginBottom: "0.75rem"}}>
              <label htmlFor="time-start" style={{display: "block", marginBottom: "0.25rem"}}>
                Time Start:
              </label>
              <input
                id="time-start"
                type="time"
                value={recurringForm.timeStart}
                onChange={(e) => setRecurringForm({
                  ...recurringForm,
                  timeStart: e.target.value,
                })}
                style={{padding: "0.5rem", width: "100%"}}
              />
            </div>

            <div style={{marginBottom: "0.75rem"}}>
              <label htmlFor="time-end" style={{display: "block", marginBottom: "0.25rem"}}>
                Time End:
              </label>
              <input
                id="time-end"
                type="time"
                value={recurringForm.timeEnd}
                onChange={(e) => setRecurringForm({
                  ...recurringForm,
                  timeEnd: e.target.value,
                })}
                style={{padding: "0.5rem", width: "100%"}}
              />
            </div>

            <button
              onClick={handleCreateRecurring}
              disabled={recurringMutation.isPending}
              style={{
                padding: "0.75rem 1.5rem",
                backgroundColor: recurringMutation.isPending ? "#ccc" : "#28a745",
                color: "#fff",
                border: "none",
                borderRadius: "4px",
                cursor: recurringMutation.isPending ? "not-allowed" : "pointer",
                width: "100%",
              }}
            >
              {recurringMutation.isPending ? "Creating recurring bookings..." : "Create Recurring Booking"}
            </button>
          </div>
        )}

        {bookingError && (
          <p style={{color: "red", marginTop: "0.75rem"}}>{bookingError}</p>
        )}

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "0.5rem",
            marginTop: "1rem",
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{padding: "0.4rem 0.8rem", cursor: "pointer"}}
            disabled={bookingMutation.isPending}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};