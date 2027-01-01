import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchWithAuth } from '../api';

const normalizeList = (data) => (Array.isArray(data) ? data : data?.results || []);

export function useDebounce(value, delayMs = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

const REF_STALE_TIME = 5 * 60 * 1000;

export function useCourses(options = {}) {
  return useQuery({
    queryKey: ['courses'],
    queryFn: async ({ signal }) => normalizeList(await fetchWithAuth('/api/admin/courses/', { signal })),
    staleTime: REF_STALE_TIME,
    ...options,
  });
}

export function useStudents(options = {}) {
  return useQuery({
    queryKey: ['students'],
    queryFn: async ({ signal }) => normalizeList(await fetchWithAuth('/api/students/', { signal })),
    staleTime: REF_STALE_TIME,
    ...options,
  });
}

export function useTrainers(options = {}) {
  return useQuery({
    queryKey: ['trainers'],
    queryFn: async ({ signal }) => normalizeList(await fetchWithAuth('/api/trainers/', { signal })),
    staleTime: REF_STALE_TIME,
    ...options,
  });
}

export function useSyllabus(domainId, duration, options = {}) {
  const durStr = duration !== undefined && duration !== null ? String(duration) : '';
  return useQuery({
    queryKey: ['syllabus', String(domainId || ''), durStr || 'all'],
    queryFn: async ({ signal }) => {
      const url = durStr
        ? `/api/admin/syllabus/?domain=${domainId}&duration=${durStr}`
        : `/api/admin/syllabus/?domain=${domainId}`;
      return normalizeList(await fetchWithAuth(url, { signal }));
    },
    enabled: Boolean(domainId) && (options.enabled ?? true),
    staleTime: REF_STALE_TIME,
    ...options,
  });
}

export function useNotifications(options = {}) {
  return useQuery({
    queryKey: ['notifications'],
    queryFn: ({ signal }) => fetchWithAuth('/api/notifications/', { signal }),
    staleTime: REF_STALE_TIME,
    ...options,
  });
}

export function useAdminDashboard(options = {}) {
  return useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: ({ signal }) => fetchWithAuth('/api/admin/dashboard/', { signal }),
    ...options,
  });
}

export function prefetchRouteQueries(queryClient, to, isAdmin) {
  if (!queryClient || !to) return;
  if (to === '/admin-dashboard' && isAdmin) {
    queryClient.prefetchQuery({
      queryKey: ['admin-dashboard'],
      queryFn: ({ signal }) => fetchWithAuth('/api/admin/dashboard/', { signal }),
      staleTime: 2 * 60 * 1000,
    });
  } else if (to === '/students') {
    queryClient.prefetchQuery({
      queryKey: ['students'],
      queryFn: async ({ signal }) => normalizeList(await fetchWithAuth('/api/students/', { signal })),
      staleTime: REF_STALE_TIME,
    });
  } else if (to === '/course-studio' || to === '/syllabus') {
    queryClient.prefetchQuery({
      queryKey: ['courses'],
      queryFn: async ({ signal }) => normalizeList(await fetchWithAuth('/api/admin/courses/', { signal })),
      staleTime: REF_STALE_TIME,
    });
  } else if (to === '/trainers') {
    queryClient.prefetchQuery({
      queryKey: ['admin-trainers'],
      queryFn: ({ signal }) => fetchWithAuth('/api/admin/trainers/', { signal }),
      staleTime: 2 * 60 * 1000,
    });
  } else if (to === '/daily-tasks') {
    queryClient.prefetchQuery({
      queryKey: ['daily-tasks', isAdmin ? 'admin' : 'trainer'],
      queryFn: ({ signal }) => fetchWithAuth(isAdmin ? '/api/admin/tasks/' : '/api/trainer/tasks/', { signal }),
      staleTime: 2 * 60 * 1000,
    });
  } else if (to === '/attendance') {
    queryClient.prefetchQuery({
      queryKey: ['students'],
      queryFn: async ({ signal }) => normalizeList(await fetchWithAuth('/api/students/', { signal })),
      staleTime: REF_STALE_TIME,
    });
  } else if (to === '/leave-requests' && isAdmin) {
    queryClient.prefetchQuery({
      queryKey: ['admin-leaves'],
      queryFn: ({ signal }) => fetchWithAuth('/api/admin/leaves/', { signal }),
      staleTime: 2 * 60 * 1000,
    });
  } else if (to === '/mentor-dashboard') {
    queryClient.prefetchQuery({
      queryKey: ['mentor-dashboard'],
      queryFn: ({ signal }) => fetchWithAuth('/api/dashboard/mentor/', { signal }),
      staleTime: 2 * 60 * 1000,
    });
  } else if (to === '/trainer-profile') {
    queryClient.prefetchQuery({
      queryKey: ['trainer-profile'],
      queryFn: ({ signal }) => fetchWithAuth('/api/trainer/profile/', { signal }),
      staleTime: 2 * 60 * 1000,
    });
  }
}
