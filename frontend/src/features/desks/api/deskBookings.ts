import {useAuth} from "@/features/auth/AuthContext";
import {useMutation, useQuery} from "@tanstack/react-query";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "";

export type AvailabilityStatus = "AVAILABLE" | "BOOKED";

export type AvailabilitySlot = {
  startAt: string; // ISO-like string
  endAt: string;
  status: AvailabilityStatus;
};

export type CreateBookingInput = {
  deskId: number;
  startAt: string;
  endAt: string;
};

export type DayOfWeek =
  | "MONDAY"
  | "TUESDAY"
  | "WEDNESDAY"
  | "THURSDAY"
  | "FRIDAY"
  | "SATURDAY"
  | "SUNDAY";

export type CreateRecurringBookingInput = {
  deskId: number;
  dayOfWeek: DayOfWeek;
  startDate: string; // "YYYY-MM-DD"
  endDate: string; // "YYYY-MM-DD"
  timeStart: string; // "HH:mm"
  timeEnd: string; // "HH:mm"
};

export type RecurringBookingResult = {
  seriesId: number;
  bookings: Array<{
    id: number;
    deskId: number;
    userId: number;
    startAt: string;
    endAt: string;
    seriesId: number;
  }>;
};

type ApiError = {
  message?: string;
};

async function fetchDeskAvailability(
  accessToken: string | null,
  deskId: number,
  startAt: string,
  endAt: string,
): Promise<AvailabilitySlot[]> {
  if (!accessToken) {
    throw new Error("Not authenticated");
  }

  const params = new URLSearchParams({
    startAt,
    endAt,
  });

  const response = await fetch(
    `${API_BASE_URL}/desks/${deskId}/availability?${params.toString()}`,
    {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  if (!response.ok) {
    let errorBody: ApiError | undefined;
    try {
      errorBody = (await response.json()) as ApiError;
    } catch {
      // ignore parse error
    }

    const message =
      errorBody?.message ||
      (response.status === 401
        ? "You are not authorized to view desk availability."
        : "Failed to load desk availability.");

    throw new Error(message);
  }

  return (await response.json()) as AvailabilitySlot[];
}

export function useDeskAvailabilityQuery(
  deskId: number | null | undefined,
  startAt: string | null,
  endAt: string | null,
) {
  const {accessToken} = useAuth();

  return useQuery<AvailabilitySlot[], Error>({
    queryKey: ["deskAvailability", deskId, startAt, endAt],
    queryFn: () =>
      fetchDeskAvailability(
        accessToken,
        deskId as number,
        startAt as string,
        endAt as string,
      ),
    enabled: !!accessToken && !!deskId && !!startAt && !!endAt,
  });
}

async function createBooking(
  accessToken: string | null,
  input: CreateBookingInput,
) {
  if (!accessToken) {
    throw new Error("Not authenticated");
  }

  const {deskId, startAt, endAt} = input;

  const response = await fetch(`${API_BASE_URL}/desks/${deskId}/bookings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({startAt, endAt}),
  });

  if (!response.ok) {
    let errorBody: ApiError | undefined;
    try {
      errorBody = (await response.json()) as ApiError;
    } catch {
      // ignore parse error
    }

    const message =
      errorBody?.message ||
      (response.status === 401
        ? "You are not authorized to create bookings."
        : "Failed to create booking.");

    throw new Error(message);
  }

  return await response.json();
}

export function useCreateBookingMutation() {
  const {accessToken} = useAuth();

  return useMutation({
    mutationFn: (input: CreateBookingInput) => createBooking(accessToken, input),
  });
}

async function createRecurringBooking(
  accessToken: string | null,
  input: CreateRecurringBookingInput,
): Promise<RecurringBookingResult> {
  if (!accessToken) {
    throw new Error("Not authenticated");
  }

  const {deskId, ...body} = input;

  const response = await fetch(
    `${API_BASE_URL}/desks/${deskId}/bookings/recurring`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(body),
    },
  );

  if (!response.ok) {
    let errorBody: ApiError | undefined;
    try {
      errorBody = (await response.json()) as ApiError;
    } catch {
      // ignore parse error
    }

    const message =
      errorBody?.message ||
      (response.status === 401
        ? "You are not authorized to create recurring bookings."
        : "Failed to create recurring booking.");

    throw new Error(message);
  }

  return (await response.json()) as RecurringBookingResult;
}

export function useCreateRecurringBookingMutation() {
  const {accessToken} = useAuth();

  return useMutation({
    mutationFn: (input: CreateRecurringBookingInput) =>
      createRecurringBooking(accessToken, input),
  });
}