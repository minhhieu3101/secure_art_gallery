
import { jest } from '@jest/globals';
import { GalleryEventsService } from './gallery_events.service';
import { GalleryEventType } from '../../commons/enum/events.enum';

type AnyMock = jest.Mock<(...args: any[]) => any>;

describe('GalleryEventsService', () => {
    let service: GalleryEventsService;

    let eventRepository: {
        getByCondition: AnyMock;
        save: AnyMock;
        getAllByCondition: AnyMock;
    };

    let roomService: {
        getRoomByNumber: AnyMock;
        getRoom: AnyMock;
    };

    let userService: {
        getbyEmail: AnyMock;
        getYourInfo: AnyMock;
    };

    let auditService: {
        appendLog: AnyMock;
    };

    const person = {
        id: 'person-1',
        email: 'visitor@example.com',
    };

    const employee = {
        id: 'employee-1',
        email: 'staff@example.com',
        role: 'Employee',
    };

    beforeEach(() => {
        eventRepository = {
            getByCondition: jest.fn<(...args: any[]) => Promise<any>>()
                .mockResolvedValue(null),

            save: jest.fn<(...args: any[]) => Promise<any>>()
                .mockImplementation(async (event: any) => ({
                    id: 'event-1',
                    ...event,
                })),

            getAllByCondition: jest.fn<(...args: any[]) => Promise<any>>()
                .mockResolvedValue([]),
        };

        roomService = {
            getRoomByNumber: jest.fn<(...args: any[]) => Promise<any>>(),
            getRoom: jest.fn<(...args: any[]) => Promise<any>>(),
        };

        userService = {
            getbyEmail: jest.fn<(...args: any[]) => Promise<any>>()
                .mockResolvedValue(person),

            getYourInfo: jest.fn<(...args: any[]) => Promise<any>>()
                .mockResolvedValue(employee),
        };

        auditService = {
            appendLog: jest.fn<(...args: any[]) => Promise<any>>()
                .mockResolvedValue(undefined),
        };

        service = new GalleryEventsService(
            eventRepository as any,
            roomService as any,
            userService as any,
            auditService as any,
        );
    });

    it('records a gallery entry for a known person', async () => {
        const result = await service.enterGallery(person.email, employee.id);

        expect(eventRepository.save).toHaveBeenCalledWith(
            expect.objectContaining({
                event_type: GalleryEventType.ENTER_GALLERY,
                person,
                recorded_by: employee,
            }),
        );

        expect(auditService.appendLog).toHaveBeenCalledWith(
            person.id,
            expect.stringContaining('entered the gallery'),
        );

        expect(result.event_type).toBe(GalleryEventType.ENTER_GALLERY);
    });

    it('prevents a person from entering the gallery twice without leaving', async () => {
        eventRepository.getByCondition.mockResolvedValue({
            event_type: GalleryEventType.ENTER_GALLERY,
        });

        await expect(
            service.enterGallery(person.email, employee.id),
        ).rejects.toThrow('Person is already inside the gallery');

        expect(eventRepository.save).not.toHaveBeenCalled();
    });

    it('rejects a gallery entry when the person cannot be found', async () => {
        userService.getbyEmail.mockResolvedValue(null);

        await expect(
            service.enterGallery(person.email, employee.id),
        ).rejects.toThrow('Can not find person');

        expect(eventRepository.save).not.toHaveBeenCalled();
    });

    it('prevents leaving the gallery while the person is still in a room', async () => {
        eventRepository.getByCondition.mockResolvedValue({
            event_type: GalleryEventType.ENTER_ROOM,
        });

        await expect(
            service.leaveGallery(person.email, employee.id),
        ).rejects.toThrow('Person must leave the room before leaving the gallery');

        expect(eventRepository.save).not.toHaveBeenCalled();
    });

    it('prevents entering a room before entering the gallery', async () => {
        roomService.getRoomByNumber.mockResolvedValue({
            id: 'room-1',
            people: 0,
            occupancy: 5,
        });

        eventRepository.getByCondition.mockResolvedValue(null);

        await expect(
            service.enterRoom(person.email, 101, employee.id),
        ).rejects.toThrow('Person is not inside the gallery');

        expect(eventRepository.save).not.toHaveBeenCalled();
    });

    it('records room entry and increments the room occupancy count', async () => {
        const room = {
            id: 'room-1',
            number: 101,
            people: 1,
            occupancy: 5,
            save: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
        };

        roomService.getRoomByNumber.mockResolvedValue(room);

        eventRepository.getByCondition.mockResolvedValue({
            event_type: GalleryEventType.ENTER_GALLERY,
        });

        const result = await service.enterRoom(person.email, 101, employee.id);

        expect(result.event_type).toBe(GalleryEventType.ENTER_ROOM);
        expect(room.people).toBe(2);
        expect(room.save).toHaveBeenCalled();

        expect(auditService.appendLog).toHaveBeenCalledWith(
            person.id,
            expect.stringContaining('entered Room 101'),
        );
    });

    it('rejects room entry when the room is full and removes the provisional event', async () => {
        const room = {
            id: 'room-1',
            number: 101,
            people: 5,
            occupancy: 5,
            save: jest.fn<() => Promise<void>>(),
        };

        const provisionalEvent = {
            id: 'event-1',
            remove: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
        };

        roomService.getRoomByNumber.mockResolvedValue(room);

        eventRepository.getByCondition.mockResolvedValue({
            event_type: GalleryEventType.ENTER_GALLERY,
        });

        eventRepository.save.mockResolvedValue(provisionalEvent);

        await expect(
            service.enterRoom(person.email, 101, employee.id),
        ).rejects.toThrow('This room does not have sufficient capacity');

        expect(provisionalEvent.remove).toHaveBeenCalled();
        expect(room.save).not.toHaveBeenCalled();
        expect(auditService.appendLog).not.toHaveBeenCalled();
    });

    it('rejects leaving a room when the person is not inside that room', async () => {
        const room = {
            id: 'room-2',
            number: 202,
            people: 1,
            save: jest.fn(),
        };

        roomService.getRoomByNumber.mockResolvedValue(room);

        eventRepository.getByCondition.mockResolvedValue({
            event_type: GalleryEventType.ENTER_ROOM,
            room: { id: 'room-1' },
        });

        await expect(
            service.leaveRoom(person.email, 202, employee.id),
        ).rejects.toThrow('Person is not inside Room 202');

        expect(eventRepository.save).not.toHaveBeenCalled();
    });

    it('records room exit and decrements the room occupancy count', async () => {
        const room = {
            id: 'room-1',
            number: 101,
            people: 2,
            save: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
        };

        roomService.getRoomByNumber.mockResolvedValue(room);

        eventRepository.getByCondition.mockResolvedValue({
            event_type: GalleryEventType.ENTER_ROOM,
            room: { id: 'room-1' },
        });

        const result = await service.leaveRoom(person.email, 101, employee.id);

        expect(result.event_type).toBe(GalleryEventType.LEAVE_ROOM);
        expect(room.people).toBe(1);
        expect(room.save).toHaveBeenCalled();

        expect(auditService.appendLog).toHaveBeenCalledWith(
            person.id,
            expect.stringContaining('left Room 101'),
        );
    });

    it('returns only people whose latest event is ENTER_ROOM for the requested room', async () => {
        roomService.getRoom.mockResolvedValue({ id: 'room-1' });

        eventRepository.getAllByCondition.mockResolvedValue([
            {
                event_type: GalleryEventType.ENTER_ROOM,
                person,
                room: { id: 'room-1' },
            },
            {
                event_type: GalleryEventType.LEAVE_ROOM,
                person: { id: 'person-2' },
                room: { id: 'room-1' },
            },
        ]);

        await expect(
            service.getPeopleInRoom('room-1'),
        ).resolves.toEqual([person]);
    });
});
