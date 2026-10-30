from apps.notifications.delivery import NotificationDispatcher


def notify_trip_dispatch(trip):
    """Notify assigned driver and company managers about dispatch."""
    subject = f"Freight Corridor Dispatched: {trip.trip_number}"
    message = (
        f"Trip {trip.trip_number} has been scheduled & dispatched.\n"
        f"Origin: {trip.origin_name}\n"
        f"Destination: {trip.destination_name}\n"
        f"Assigned Vehicle: {trip.vehicle.registration_number}\n"
        f"Assigned Driver: {trip.driver.full_name}\n"
        f"Departure: {trip.scheduled_departure}\n"
        f"Customer: {trip.customer_name or 'General Freight'}"
    )

    # Dispatch to driver
    if trip.driver and trip.driver.user:
        NotificationDispatcher.dispatch(
            company=trip.company,
            user=trip.driver.user,
            template_name='trip_dispatched',
            subject=subject,
            message=message,
            link_url='/',
            severity='info',
            notification_type='trip_assigned'
        )


def notify_roadside_delay(trip, incident_type, description, delay_hours):
    """Notify operations managers about a roadside breakdown or delay."""
    subject = f"DELAY ALERT: Trip {trip.trip_number} ({trip.vehicle.registration_number})"
    message = (
        f"An operational incident was reported along corridor {trip.origin_name} ➔ {trip.destination_name}.\n"
        f"Incident: {incident_type.upper()}\n"
        f"Estimated Delay: {delay_hours} hours\n"
        f"Details: {description}\n"
        f"Driver: {trip.driver.full_name} ({trip.driver.phone})"
    )

    # Dispatch to company primary users / managers
    managers = trip.company.primary_users.filter(role__in=['company_admin', 'dispatcher'])
    for mgr in managers:
        NotificationDispatcher.dispatch(
            company=trip.company,
            user=mgr,
            template_name='trip_delay',
            subject=subject,
            message=message,
            link_url='/trips',
            severity='warning',
            notification_type='delay_alert'
        )


def notify_pod_completed(pod):
    """Notify operations & customer contact that Proof of Delivery was captured."""
    trip = pod.trip
    subject = f"Delivered & Verified POD: Trip {trip.trip_number}"
    message = (
        f"Consignment has been delivered and verified by recipient.\n"
        f"Recipient Name: {pod.recipient_name}\n"
        f"Delivery Time: {pod.delivery_timestamp}\n"
        f"Recipient Phone: {pod.recipient_phone or 'N/A'}\n"
        f"Destination: {trip.destination_name}\n"
        f"Notes: {pod.notes or 'No remarks'}"
    )

    managers = trip.company.primary_users.filter(role__in=['company_admin', 'dispatcher', 'accountant'])
    for mgr in managers:
        NotificationDispatcher.dispatch(
            company=trip.company,
            user=mgr,
            template_name='pod_confirmed',
            subject=subject,
            message=message,
            link_url='/trips',
            severity='success',
            notification_type='trip_completed'
        )


def notify_maintenance_due(schedule):
    """Notify fleet maintenance specialist about approaching or overdue vehicle threshold."""
    vehicle = schedule.vehicle
    subject = f"MAINTENANCE ALERT: {vehicle.registration_number} - {schedule.service_title}"
    status_label = "OVERDUE" if schedule.is_overdue() else "UPCOMING"
    message = (
        f"Vehicle preventive maintenance is {status_label}.\n"
        f"Vehicle: {vehicle.registration_number} ({vehicle.make} {vehicle.model_name})\n"
        f"Service: {schedule.service_title}\n"
        f"Current Odometer: {vehicle.odometer} km\n"
        f"Due At Odometer: {schedule.next_due_odometer} km\n"
        f"Please schedule a workshop bay reservation."
    )

    managers = schedule.company.primary_users.filter(role__in=['company_admin', 'maintenance', 'dispatcher'])
    for mgr in managers:
        NotificationDispatcher.dispatch(
            company=schedule.company,
            user=mgr,
            template_name='maintenance_due',
            subject=subject,
            message=message,
            link_url='/maintenance',
            severity='critical' if schedule.is_overdue() else 'warning',
            notification_type='maintenance_due'
        )
