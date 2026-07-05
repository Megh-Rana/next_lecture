/**
 * Android home screen widget showing current/next lecture.
 *
 * Uses react-native-android-widget primitives (FlexWidget, TextWidget, etc.)
 * since actual React Native components can't run in the widget process.
 */
import React from "react";
import {
  FlexWidget,
  TextWidget,
  type WidgetInfo,
  type ColorProp,
} from "react-native-android-widget";

interface NextLectureWidgetProps {
  status: "current" | "upcoming" | "none" | "no_timetable" | "no_batch";
  subjectShort?: string;
  subjectFull?: string;
  room?: string;
  faculty?: string;
  timeLabel?: string; // "9:10 AM – 10:10 AM"
  statusLabel?: string; // "Happening Now" | "Up Next" | "Starts in 15 min"
  accentColor?: ColorProp;
  day?: string;
}

export function NextLectureWidget(props: NextLectureWidgetProps) {
  const {
    status,
    subjectShort = "",
    subjectFull = "",
    room = "",
    faculty = "",
    timeLabel = "",
    statusLabel = "",
    accentColor = "#6366F1",
    day = "",
  } = props;

  // No timetable state
  if (status === "no_timetable") {
    return (
      <FlexWidget
        style={{
          height: "match_parent",
          width: "match_parent",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: "#111827",
          borderRadius: 20,
          padding: 16,
        }}
        clickAction="OPEN_APP"
      >
        <TextWidget
          text="📚"
          style={{ fontSize: 28 }}
        />
        <TextWidget
          text="Tap to import timetable"
          style={{
            fontSize: 13,
            color: "#94A3B8",
            marginTop: 8,
          }}
        />
      </FlexWidget>
    );
  }

  // No batch selected
  if (status === "no_batch") {
    return (
      <FlexWidget
        style={{
          height: "match_parent",
          width: "match_parent",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: "#111827",
          borderRadius: 20,
          padding: 16,
        }}
        clickAction="OPEN_APP"
      >
        <TextWidget
          text="🎯"
          style={{ fontSize: 28 }}
        />
        <TextWidget
          text="Tap to select your batch"
          style={{
            fontSize: 13,
            color: "#94A3B8",
            marginTop: 8,
          }}
        />
      </FlexWidget>
    );
  }

  // No more lectures
  if (status === "none") {
    return (
      <FlexWidget
        style={{
          height: "match_parent",
          width: "match_parent",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: "#111827",
          borderRadius: 20,
          padding: 16,
        }}
        clickAction="OPEN_APP"
      >
        <TextWidget
          text="🎉"
          style={{ fontSize: 28 }}
        />
        <TextWidget
          text="No more lectures today!"
          style={{
            fontSize: 14,
            fontWeight: "600",
            color: "#F1F5F9",
            marginTop: 8,
          }}
        />
        <TextWidget
          text="Enjoy your free time"
          style={{
            fontSize: 12,
            color: "#64748B",
            marginTop: 4,
          }}
        />
      </FlexWidget>
    );
  }

  // Current or upcoming lecture
  const isNow = status === "current";
  const statusBgColor = isNow ? "#10B98133" : "#6366F133";
  const statusTextColor = isNow ? "#10B981" : "#818CF8";

  return (
    <FlexWidget
      style={{
        height: "match_parent",
        width: "match_parent",
        flexDirection: "row",
        backgroundColor: "#111827",
        borderRadius: 20,
        overflow: "hidden",
      }}
      clickAction="OPEN_APP"
    >
      {/* Accent bar */}
      <FlexWidget
        style={{
          width: 5,
          height: "match_parent",
          backgroundColor: accentColor,
        }}
      />

      {/* Content */}
      <FlexWidget
        style={{
          flex: 1,
          flexDirection: "column",
          padding: 14,
          justifyContent: "center",
        }}
      >
        {/* Status badge row */}
        <FlexWidget
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginBottom: 6,
          }}
        >
          <FlexWidget
            style={{
              backgroundColor: statusBgColor,
              borderRadius: 12,
              paddingHorizontal: 8,
              paddingVertical: 3,
            }}
          >
            <TextWidget
              text={statusLabel}
              style={{
                fontSize: 10,
                fontWeight: "700",
                color: statusTextColor,
                letterSpacing: 0.5,
              }}
            />
          </FlexWidget>
          {day ? (
            <TextWidget
              text={`  ${day}`}
              style={{
                fontSize: 10,
                color: "#64748B",
              }}
            />
          ) : null}
        </FlexWidget>

        {/* Subject name */}
        <TextWidget
          text={subjectShort}
          style={{
            fontSize: 22,
            fontWeight: "800",
            color: accentColor,
            letterSpacing: -0.3,
          }}
        />

        {/* Full name */}
        {subjectFull ? (
          <TextWidget
            text={subjectFull}
            style={{
              fontSize: 11,
              color: "#94A3B8",
              marginTop: 2,
            }}
            maxLines={1}
          />
        ) : null}

        {/* Room & Faculty row */}
        <FlexWidget
          style={{
            flexDirection: "row",
            marginTop: 8,
            alignItems: "center",
          }}
        >
          <TextWidget
            text={`📍 ${room}`}
            style={{
              fontSize: 12,
              color: "#94A3B8",
            }}
          />
          <TextWidget
            text={`    👤 ${faculty}`}
            style={{
              fontSize: 12,
              color: "#94A3B8",
            }}
          />
        </FlexWidget>

        {/* Time */}
        {timeLabel ? (
          <TextWidget
            text={timeLabel}
            style={{
              fontSize: 11,
              color: "#64748B",
              marginTop: 4,
            }}
          />
        ) : null}
      </FlexWidget>
    </FlexWidget>
  );
}
