import { HttpException } from '@nestjs/common';
import { RoomService } from './rooms.service';
import { RoomRepository } from './rooms.repository';
import { AuditService } from '../audit/audit.service';
import { RoomStatus } from '../../commons/enum/room.status';
import { jest } from '@jest/globals';

describe('RoomService', () => {
    let service: RoomService;
    let roomRepository: jest.Mocked<RoomRepository>;
    let auditService: jest.Mocked<AuditService>;

    beforeEach(() => {
        roomRepository = {
            save: jest.fn(),
            getByCondition: jest.fn(),
            getById: jest.fn(),
            getAll: jest.fn(),
            getAllByCondition: jest.fn(),
        } as unknown as jest.Mocked<RoomRepository>;

        auditService = {
            appendLog: jest.fn(),
        } as unknown as jest.Mocked<AuditService>;

        service = new RoomService(roomRepository, auditService);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    // 1. Create Room
    describe('createRoom', () => {
        it('should create a room and write an audit log', async () => {
            const room = { number: 101, occupancy: 20 };
            roomRepository.save.mockResolvedValue(room as any);

            await service.createRoom(101, 20, 'admin-1');

            expect(roomRepository.save).toHaveBeenCalledWith({
                number: 101,
                occupancy: 20,
            });

            expect(auditService.appendLog).toHaveBeenCalledWith('admin-1', 'Admin admin-1 created Room 101');
        });

        it('should throw an error if saving the room fails', async () => {
            const error = new Error('Database error');
            roomRepository.save.mockRejectedValue(error);

            await expect(service.createRoom(101, 20, 'admin-1')).rejects.toThrow(error);

            expect(auditService.appendLog).not.toHaveBeenCalled();
        });
    });

    // 2. Change Room Status
    describe('changeRoomStatus', () => {
        it('should throw an error if the room does not exist', async () => {
            roomRepository.getByCondition.mockResolvedValue(null as any);

            await expect(service.changeRoomStatus(101, RoomStatus.open, 'admin-1')).rejects.toThrow(HttpException);

            expect(roomRepository.save).not.toHaveBeenCalled();
        });

        it('should throw an error if the room already has the requested status', async () => {
            const room = {
                number: 101,
                status: RoomStatus.open,
            };

            roomRepository.getByCondition.mockResolvedValue(room as any);

            await expect(service.changeRoomStatus(101, RoomStatus.open, 'admin-1')).rejects.toThrow(HttpException);

            expect(roomRepository.save).not.toHaveBeenCalled();
        });

        it('should update room status and write an audit log', async () => {
            const nextStatus = Object.values(RoomStatus).find((status) => status !== RoomStatus.open) as RoomStatus;

            const room = {
                number: 101,
                status: RoomStatus.open,
            };

            roomRepository.getByCondition.mockResolvedValue(room as any);
            roomRepository.save.mockResolvedValue(room as any);

            await service.changeRoomStatus(101, nextStatus, 'admin-1');

            expect(room.status).toBe(nextStatus);
            expect(roomRepository.save).toHaveBeenCalledWith(room);

            expect(auditService.appendLog).toHaveBeenCalledWith(
                'admin-1',
                `Admin changed Room 101 status to ${nextStatus}`,
            );
        });
    });

    // 3. Get Room By ID
    describe('getRoom', () => {
        it('should return a room by ID', async () => {
            const room = { id: 'room-1', number: 101 };
            roomRepository.getById.mockResolvedValue(room as any);

            const result = await service.getRoom('room-1');

            expect(result).toEqual(room);
            expect(roomRepository.getById).toHaveBeenCalledWith('room-1');
        });
    });

    // 4. Get Room By Number
    describe('getRoomByNumber', () => {
        it('should return an opened room by room number', async () => {
            const room = {
                number: 101,
                status: RoomStatus.open,
            };

            roomRepository.getByCondition.mockResolvedValue(room as any);

            const result = await service.getRoomByNumber(101);

            expect(result).toEqual(room);
            expect(roomRepository.getByCondition).toHaveBeenCalledWith({
                where: {
                    number: 101,
                    status: RoomStatus.open,
                },
            });
        });
    });

    // 5. Get All Rooms
    describe('getAllRoom', () => {
        it('should return all rooms', async () => {
            const rooms = [{ number: 101 }, { number: 102 }];

            roomRepository.getAll.mockResolvedValue(rooms as any);

            const result = await service.getAllRoom();

            expect(result).toEqual(rooms);
            expect(roomRepository.getAll).toHaveBeenCalled();
        });
    });

    // 6. Get All Opened Rooms
    describe('getAllOpenedRoom', () => {
        it('should return only opened rooms', async () => {
            const rooms = [
                { number: 101, status: RoomStatus.open },
                { number: 102, status: RoomStatus.open },
            ];

            roomRepository.getAllByCondition.mockResolvedValue(rooms as any);

            const result = await service.getAllOpenedRoom();

            expect(result).toEqual(rooms);
            expect(roomRepository.getAllByCondition).toHaveBeenCalledWith({
                where: {
                    status: RoomStatus.open,
                },
            });
        });
    });
});
