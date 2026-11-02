from apps.notifications.delivery import NotificationDispatcher


def get_company_users_by_roles(company, roles):
    """Retrieve active users belonging to a company matching the specified roles."""
    if not company:
        return []
    from apps.accounts.models import User, CompanyMembership
    user_ids = set(CompanyMembership.objects.filter(company=company, role__in=roles, is_active=True).values_list('user_id', flat=True))
    if hasattr(company, 'primary_users'):
        user_ids.update(company.primary_users.filter(role__in=roles, is_active=True).values_list('id', flat=True))
    return list(User.objects.filter(id__in=user_ids))


def notify_trip_dispatch(trip):
    """Notify assigned driver and company managers about dispatch."""
    subject = f"Freight Corridor Dispatched: {trip.trip_number}"
    veh_reg = trip.vehicle.registration_number if trip.vehicle else 'TBD'
    drv_name = trip.driver.full_name if trip.driver else 'Unassigned'
    message = (
        f"Trip {trip.trip_number} has been scheduled & dispatched.\n"
        f"Origin: {trip.origin_name}\n"
        f"Destination: {trip.destination_name}\n"
        f"Assigned Vehicle: {veh_reg}\n"
        f"Assigned Driver: {drv_name}\n"
        f"Departure: {trip.scheduled_departure}\n"
        f"Customer: {trip.customer_name or 'General Freight'}"
    )

    # 1. Dispatch to driver
    if trip.driver and trip.driver.user:
        NotificationDispatcher.dispatch(
            company=trip.company,
            user=trip.driver.user,
            template_name='trip_dispatched',
            subject=subject,
            message=message,
            link_url='/',
            severity='info',
            notification_type='trip_assigned',
            event_category='trip_dispatch'
        )

    # 2. Dispatch to company operations managers
    for mgr in get_company_users_by_roles(trip.company, ['company_admin', 'dispatcher']):
        NotificationDispatcher.dispatch(
            company=trip.company,
            user=mgr,
            template_name='trip_dispatched',
            subject=subject,
            message=message,
            link_url='/trips',
            severity='info',
            notification_type='trip_assigned',
            event_category='trip_dispatch'
        )


def notify_roadside_delay(trip, incident_type, description, delay_hours):
    """Notify operations managers about a roadside breakdown or delay."""
    veh_reg = trip.vehicle.registration_number if trip.vehicle else 'Vehicle'
    drv_info = f"{trip.driver.full_name} ({trip.driver.phone})" if trip.driver else 'Unassigned'
    subject = f"DELAY ALERT: Trip {trip.trip_number} ({veh_reg})"
    message = (
        f"An operational incident was reported along corridor {trip.origin_name} ➔ {trip.destination_name}.\n"
        f"Incident: {str(incident_type).upper()}\n"
        f"Estimated Delay: {delay_hours} hours\n"
        f"Details: {description}\n"
        f"Driver: {drv_info}"
    )

    category = 'breakdowns' if str(incident_type).lower() in ['breakdown', 'accident'] else 'delays'

    for mgr in get_company_users_by_roles(trip.company, ['company_admin', 'dispatcher']):
        NotificationDispatcher.dispatch(
            company=trip.company,
            user=mgr,
            template_name='trip_delay',
            subject=subject,
            message=message,
            link_url='/trips',
            severity='warning',
            notification_type='delay_alert',
            event_category=category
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

    for mgr in get_company_users_by_roles(trip.company, ['company_admin', 'dispatcher', 'accountant']):
        NotificationDispatcher.dispatch(
            company=trip.company,
            user=mgr,
            template_name='pod_confirmed',
            subject=subject,
            message=message,
            link_url='/trips',
            severity='success',
            notification_type='trip_completed',
            event_category='pod'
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

    for mgr in get_company_users_by_roles(schedule.company, ['company_admin', 'maintenance', 'dispatcher']):
        NotificationDispatcher.dispatch(
            company=schedule.company,
            user=mgr,
            template_name='maintenance_due',
            subject=subject,
            message=message,
            link_url='/maintenance',
            severity='critical' if schedule.is_overdue() else 'warning',
            notification_type='maintenance_due',
            event_category='maintenance'
        )


def notify_team_invitation(invitation, accept_url: str):
    """Notify invited user with personalized invitation link and onboarding instructions."""
    company_name = invitation.company.name if invitation.company else "CargoFlow"
    subject = f"You are invited to join {company_name} on CargoFlow"
    role_display = invitation.get_role_display()
    message = (
        f"Hello,\n\n"
        f"You have been invited by {invitation.invited_by.get_full_name()} to join {company_name} "
        f"as {role_display}.\n\n"
        f"To accept this invitation and activate your account, please click the link below:\n"
        f"{accept_url}\n\n"
        f"This secure invitation link is valid for 7 days.\n"
        f"If you did not expect this invitation, you may safely ignore this message."
    )
    return NotificationDispatcher.dispatch(
        company=invitation.company,
        recipient_email=invitation.email,
        template_name='team_invitation',
        subject=subject,
        message=message,
        link_url=accept_url,
        severity='info',
        notification_type='general',
        forced_channels=['email']
    )


def notify_otp_code(email: str, otp_code: str, purpose: str = 'verification', company=None):
    """Send 6-digit OTP code for password recovery or account verification."""
    company_name = company.name if company else "CargoFlow Platform"
    subject = f"Your {company_name} Verification Code"
    purpose_label = "password reset" if purpose == 'password_reset' else "account verification"
    message = (
        f"Hello,\n\n"
        f"Your 6-digit verification code for {purpose_label} is:\n\n"
        f"    {otp_code}\n\n"
        f"This code will expire in 10 minutes.\n"
        f"For security reasons, never share this code with anyone.\n"
        f"If you did not request this verification, please contact your administrator immediately."
    )
    return NotificationDispatcher.dispatch(
        company=company,
        recipient_email=email,
        template_name='otp_verification',
        subject=subject,
        message=message,
        severity='warning',
        notification_type='general',
        forced_channels=['email']
    )


def notify_welcome_account(user, company):
    """Send welcome onboarding email upon successful registration."""
    company_name = company.name if company else "CargoFlow"
    subject = f"Welcome to CargoFlow — {company_name}"
    message = (
        f"Welcome, {user.first_name}!\n\n"
        f"Your {company_name} transport workspace is ready on CargoFlow.\n"
        f"You can now manage vehicles, dispatch trips, invite your team, and track your fleet in real time.\n\n"
        f"Log in to your dashboard: https://cargoflow-frontend.onrender.com/login\n\n"
        f"Need assistance? Reply directly to this email or visit our help center."
    )
    return NotificationDispatcher.dispatch(
        company=company,
        user=user,
        template_name='welcome_account',
        subject=subject,
        message=message,
        severity='info',
        notification_type='general',
        forced_channels=['email', 'in_app']
    )


def notify_password_changed(user):
    """Security alert notifying user when their account password has been changed."""
    company = getattr(user, 'company', None)
    subject = "Security Notice: Your CargoFlow password was updated"
    message = (
        f"Hello {user.first_name},\n\n"
        f"This is a confirmation that the password for your CargoFlow account ({user.email}) was recently updated.\n\n"
        f"If you performed this change, no further action is necessary.\n"
        f"If you did not change your password, please contact your company administrator immediately to secure your account."
    )
    return NotificationDispatcher.dispatch(
        company=company,
        user=user,
        template_name='password_changed',
        subject=subject,
        message=message,
        severity='warning',
        notification_type='general',
        forced_channels=['email', 'in_app']
    )
