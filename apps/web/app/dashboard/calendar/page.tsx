"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Toaster } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Clock,
  AlertTriangle,
  CheckCircle,
  FileText,
} from "lucide-react";
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
  isToday,
} from "date-fns";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { customInstance } from "@/lib/axios";
import { cn } from "@/lib/utils";

// Types
interface CalendarEvent {
  date: string;
  transmitted: number;
  approaching: number;
  overdue: number;
}

// API function (mock for now)
async function getCalendarEvents(
  month: number,
  year: number
): Promise<CalendarEvent[]> {
  // In production, this would fetch from the API
  const events: CalendarEvent[] = [];
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  for (let day = 1; day <= daysInMonth; day++) {
    // Random mock data
    events.push({
      date: `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
      transmitted: Math.floor(Math.random() * 20),
      approaching: Math.random() > 0.8 ? Math.floor(Math.random() * 5) : 0,
      overdue: Math.random() > 0.95 ? Math.floor(Math.random() * 3) : 0,
    });
  }

  return events;
}

export default function CalendarPage() {
  const [currentDate, setCurrentDate] = React.useState(new Date());
  const [selectedDate, setSelectedDate] = React.useState<Date | null>(null);

  const month = currentDate.getMonth();
  const year = currentDate.getFullYear();

  // Fetch events
  const { data: events = [] } = useQuery({
    queryKey: ["calendar-events", month, year],
    queryFn: () => getCalendarEvents(month, year),
  });

  // Get days for current month view
  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });

  // Get padding days for start of week
  const startDay = monthStart.getDay();
  const paddingDays = Array(startDay).fill(null);

  // Get event for a specific day
  const getEventForDay = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return events.find((e) => e.date === dateStr);
  };

  // Selected day events
  const selectedEvent = selectedDate ? getEventForDay(selectedDate) : null;

  // Navigation
  const goToPrevMonth = () => setCurrentDate(subMonths(currentDate, 1));
  const goToNextMonth = () => setCurrentDate(addMonths(currentDate, 1));
  const goToToday = () => setCurrentDate(new Date());

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <Toaster position="top-right" richColors />

      <div className="container mx-auto p-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Compliance Calendar</h1>
            <p className="text-muted-foreground">
              Track transmission deadlines and invoice status
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={goToToday}>
              Today
            </Button>
            <Button variant="outline" size="icon" onClick={goToPrevMonth}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="font-medium min-w-[150px] text-center">
              {format(currentDate, "MMMM yyyy")}
            </span>
            <Button variant="outline" size="icon" onClick={goToNextMonth}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Legend */}
        <div className="flex gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <div className="h-3 w-3 rounded-full bg-green-500" />
            <span className="text-sm">Transmitted</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-3 w-3 rounded-full bg-yellow-500" />
            <span className="text-sm">Approaching Deadline (48hr)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-3 w-3 rounded-full bg-red-500" />
            <span className="text-sm">Overdue (72hr+)</span>
          </div>
        </div>

        <div className="grid lg:grid-cols-4 gap-6">
          {/* Calendar */}
          <Card className="lg:col-span-3">
            <CardContent className="p-0">
              {/* Weekday headers */}
              <div className="grid grid-cols-7 border-b">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                  <div
                    key={day}
                    className="p-3 text-center text-sm font-medium text-muted-foreground"
                  >
                    {day}
                  </div>
                ))}
              </div>

              {/* Days grid */}
              <div className="grid grid-cols-7">
                {/* Padding days */}
                {paddingDays.map((_, i) => (
                  <div key={`pad-${i}`} className="p-2 min-h-[100px] bg-slate-50" />
                ))}

                {/* Actual days */}
                {days.map((day) => {
                  const event = getEventForDay(day);
                  const isSelected = selectedDate && isSameDay(day, selectedDate);
                  const hasOverdue = event && event.overdue > 0;
                  const hasApproaching = event && event.approaching > 0;
                  const hasTransmitted = event && event.transmitted > 0;

                  return (
                    <button
                      key={day.toISOString()}
                      onClick={() => setSelectedDate(day)}
                      className={cn(
                        "p-2 min-h-[100px] border-b border-r text-left transition-colors",
                        isSelected && "bg-blue-50",
                        !isSelected && "hover:bg-slate-50",
                        isToday(day) && "bg-blue-50/50"
                      )}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span
                          className={cn(
                            "text-sm font-medium",
                            isToday(day) &&
                              "bg-blue-600 text-white h-6 w-6 rounded-full flex items-center justify-center"
                          )}
                        >
                          {format(day, "d")}
                        </span>
                      </div>
                      <div className="space-y-1">
                        {hasOverdue && (
                          <div className="flex items-center gap-1 text-xs text-red-600">
                            <div className="h-2 w-2 rounded-full bg-red-500" />
                            {event.overdue} overdue
                          </div>
                        )}
                        {hasApproaching && (
                          <div className="flex items-center gap-1 text-xs text-yellow-600">
                            <div className="h-2 w-2 rounded-full bg-yellow-500" />
                            {event.approaching} pending
                          </div>
                        )}
                        {hasTransmitted && (
                          <div className="flex items-center gap-1 text-xs text-green-600">
                            <div className="h-2 w-2 rounded-full bg-green-500" />
                            {event.transmitted} done
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Selected Day Details */}
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CalendarIcon className="h-5 w-5" />
                  {selectedDate
                    ? format(selectedDate, "MMMM d, yyyy")
                    : "Select a Day"}
                </CardTitle>
                <CardDescription>
                  {selectedDate ? "Invoice summary for this day" : "Click on a day to view details"}
                </CardDescription>
              </CardHeader>
              {selectedEvent && (
                <CardContent className="space-y-3">
                  <div className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
                    <div className="flex items-center gap-2">
                      <CheckCircle className="h-4 w-4 text-green-600" />
                      <span className="text-sm">Transmitted</span>
                    </div>
                    <span className="font-bold text-green-700">
                      {selectedEvent.transmitted}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-yellow-50 rounded-lg">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-yellow-600" />
                      <span className="text-sm">Approaching</span>
                    </div>
                    <span className="font-bold text-yellow-700">
                      {selectedEvent.approaching}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-red-600" />
                      <span className="text-sm">Overdue</span>
                    </div>
                    <span className="font-bold text-red-700">
                      {selectedEvent.overdue}
                    </span>
                  </div>

                  {(selectedEvent.approaching > 0 || selectedEvent.overdue > 0) && (
                    <Button className="w-full mt-4">
                      View Pending Invoices
                    </Button>
                  )}
                </CardContent>
              )}
            </Card>

            {/* Quick Stats */}
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">This Month</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Total Transmitted</span>
                  <span className="font-medium">
                    {events.reduce((sum, e) => sum + e.transmitted, 0)}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Days with Issues</span>
                  <span className="font-medium text-red-600">
                    {events.filter((e) => e.overdue > 0).length}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

